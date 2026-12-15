import ExpoModulesCore
import CoreBluetooth

public class TrailguardBleModule: Module {
  private lazy var coordinator = TrailguardBleCoordinator { [weak self] event, payload in
    self?.sendEvent(event, payload)
  }

  public func definition() -> ModuleDefinition {
    Name("TrailguardBle")

    Events("onNearbyAlert", "onBleStateChanged")

    AsyncFunction("getStateAsync") { self.coordinator.stateName }
      .runOnQueue(.main)

    AsyncFunction("startScanningAsync") { self.coordinator.startScanning() }
      .runOnQueue(.main)

    AsyncFunction("stopScanningAsync") { self.coordinator.stopScanning() }
      .runOnQueue(.main)

    AsyncFunction("startBroadcastingAsync") { (payload: String) in
      guard let data = payload.data(using: .utf8), !data.isEmpty, data.count <= 480 else {
        throw InvalidBlePayloadException()
      }
      self.coordinator.startBroadcasting(data)
    }.runOnQueue(.main)

    AsyncFunction("stopBroadcastingAsync") { self.coordinator.stopBroadcasting() }
      .runOnQueue(.main)
  }
}

private class InvalidBlePayloadException: Exception {
  override var reason: String { "BLE distress payload must contain 1 to 480 UTF-8 bytes." }
}

private final class TrailguardBleCoordinator: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
  private let serviceUUID = CBUUID(string: "7E570001-7A11-4D11-9A1E-545241494C47")
  private let alertUUID = CBUUID(string: "7E570002-7A11-4D11-9A1E-545241494C47")
  private let emit: (String, [String: Any]) -> Void
  private lazy var central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionRestoreIdentifierKey: "TrailGuardSafetyCentral"])
  private lazy var peripheral = CBPeripheralManager(delegate: self, queue: .main, options: [CBPeripheralManagerOptionRestoreIdentifierKey: "TrailGuardSafetyPeripheral"])
  private var payload = Data()
  private var wantsScan = false
  private var wantsBroadcast = false
  private var seenPayloads = Set<Int>()
  private var connectedPeripherals: [UUID: CBPeripheral] = [:]

  init(emit: @escaping (String, [String: Any]) -> Void) {
    self.emit = emit
    super.init()
    _ = central
    _ = peripheral
  }

  var stateName: String { stateName(for: central.state) }

  func startScanning() {
    wantsScan = true
    if central.state == .poweredOn {
      central.scanForPeripherals(withServices: [serviceUUID], options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
    }
  }

  func stopScanning() {
    wantsScan = false
    central.stopScan()
  }

  func startBroadcasting(_ data: Data) {
    payload = data
    wantsBroadcast = true
    publishServiceIfReady()
  }

  func stopBroadcasting() {
    wantsBroadcast = false
    peripheral.stopAdvertising()
    peripheral.removeAllServices()
    payload = Data()
  }

  // CoreBluetooth requires both restoration delegates when restoration identifiers are supplied.
  func centralManager(_ central: CBCentralManager, willRestoreState dict: [String: Any]) {
    let restored = dict[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral] ?? []
    for device in restored {
      connectedPeripherals[device.identifier] = device
      device.delegate = self
      if device.state == .connected { device.discoverServices([serviceUUID]) }
    }
    wantsScan = dict[CBCentralManagerRestoredStateScanServicesKey] != nil
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, willRestoreState dict: [String: Any]) {
    // Readable distress data lives in the app session. Do not advertise a restored
    // empty or stale alert; the session must explicitly supply a current payload.
    wantsBroadcast = false
    payload = Data()
  }

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    emit("onBleStateChanged", ["state": stateName(for: central.state)])
    if wantsScan && central.state == .poweredOn { startScanning() }
  }

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    emit("onBleStateChanged", ["state": stateName(for: peripheral.state)])
    publishServiceIfReady()
  }

  private func publishServiceIfReady() {
    guard wantsBroadcast, peripheral.state == .poweredOn else { return }
    peripheral.stopAdvertising()
    peripheral.removeAllServices()
    let characteristic = CBMutableCharacteristic(type: alertUUID, properties: [.read], value: nil, permissions: [.readable])
    let service = CBMutableService(type: serviceUUID, primary: true)
    service.characteristics = [characteristic]
    peripheral.add(service)
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didAdd service: CBService, error: Error?) {
    guard error == nil, wantsBroadcast else { return }
    peripheral.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [serviceUUID]])
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveRead request: CBATTRequest) {
    guard request.characteristic.uuid == alertUUID, request.offset <= payload.count else {
      peripheral.respond(to: request, withResult: .invalidOffset)
      return
    }
    request.value = payload.subdata(in: request.offset..<payload.count)
    peripheral.respond(to: request, withResult: .success)
  }

  func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String : Any], rssi RSSI: NSNumber) {
    connectedPeripherals[peripheral.identifier] = peripheral
    peripheral.delegate = self
    central.connect(peripheral)
  }

  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    connectedPeripherals.removeValue(forKey: peripheral.identifier)
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    connectedPeripherals.removeValue(forKey: peripheral.identifier)
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    peripheral.discoverServices([serviceUUID])
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard error == nil else { central.cancelPeripheralConnection(peripheral); return }
    peripheral.services?.filter { $0.uuid == serviceUUID }.forEach {
      peripheral.discoverCharacteristics([alertUUID], for: $0)
    }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard error == nil else { central.cancelPeripheralConnection(peripheral); return }
    if let characteristic = service.characteristics?.first(where: { $0.uuid == alertUUID }) {
      peripheral.readValue(for: characteristic)
    }
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    defer { central.cancelPeripheralConnection(peripheral) }
    guard error == nil, let data = characteristic.value, !data.isEmpty, data.count <= 480,
          let text = String(data: data, encoding: .utf8) else { return }
    let hash = data.hashValue
    guard seenPayloads.insert(hash).inserted else { return }
    if seenPayloads.count > 100 { seenPayloads.removeFirst() }
    emit("onNearbyAlert", ["payload": text, "receivedAt": Date().timeIntervalSince1970 * 1000])
  }

  private func stateName(for state: CBManagerState) -> String {
    switch state {
    case .poweredOn: return "poweredOn"
    case .poweredOff: return "poweredOff"
    case .unauthorized: return "unauthorized"
    case .unsupported: return "unsupported"
    default: return "unknown"
    }
  }
}
