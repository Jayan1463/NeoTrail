package expo.modules.trailguardble

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import android.os.ParcelUuid
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import java.util.UUID

@SuppressLint("MissingPermission")
class TrailguardBleService : Service() {
  companion object {
    const val ACTION_START_SCAN = "expo.modules.trailguardble.START_SCAN"
    const val ACTION_STOP_SCAN = "expo.modules.trailguardble.STOP_SCAN"
    const val ACTION_START_BROADCAST = "expo.modules.trailguardble.START_BROADCAST"
    const val ACTION_STOP_BROADCAST = "expo.modules.trailguardble.STOP_BROADCAST"
    const val EXTRA_PAYLOAD = "payload"
    const val MAX_PAYLOAD_BYTES = 480
    val SERVICE_UUID: UUID = UUID.fromString("7e570001-7a11-4d11-9a1e-545241494c47")
    val ALERT_UUID: UUID = UUID.fromString("7e570002-7a11-4d11-9a1e-545241494c47")
    var eventSink: ((String, Map<String, Any?>) -> Unit)? = null
  }

  private lateinit var bluetoothManager: BluetoothManager
  private val adapter get() = bluetoothManager.adapter
  private var scanner: BluetoothLeScanner? = null
  private var advertiser: BluetoothLeAdvertiser? = null
  private var gattServer: BluetoothGattServer? = null
  private var alertPayload = ByteArray(0)
  private var scanning = false
  private var broadcasting = false
  private val seenPayloads = LinkedHashSet<Int>()

  override fun onCreate() {
    super.onCreate()
    bluetoothManager = getSystemService(BLUETOOTH_SERVICE) as BluetoothManager
    createChannel()
    startForeground(5701, serviceNotification("TrailGuard nearby safety relay is active"))
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      when (intent?.action) {
        ACTION_START_SCAN -> startScanning()
        ACTION_STOP_SCAN -> stopScanning()
        ACTION_START_BROADCAST -> startBroadcasting(intent.getStringExtra(EXTRA_PAYLOAD).orEmpty())
        ACTION_STOP_BROADCAST -> stopBroadcasting()
      }
    } catch (error: Throwable) {
      eventSink?.invoke("onBleStateChanged", mapOf("state" to "unauthorized", "error" to error.message))
    }
    stopIfIdle()
    return START_STICKY
  }

  private fun hasRuntimePermissions(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    return ActivityCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED &&
      ActivityCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED &&
      ActivityCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED
  }

  private fun requireReady() {
    check(hasRuntimePermissions()) { "Bluetooth permission has not been granted" }
    check(adapter?.isEnabled == true) { "Bluetooth is turned off" }
  }

  private val scanCallback = object : ScanCallback() {
    override fun onScanResult(callbackType: Int, result: ScanResult) {
      result.device.connectGatt(this@TrailguardBleService, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
    }

    override fun onScanFailed(errorCode: Int) {
      eventSink?.invoke("onBleStateChanged", mapOf("state" to "unknown", "error" to "scan-$errorCode"))
    }
  }

  private val gattCallback = object : BluetoothGattCallback() {
    override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
      if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) gatt.discoverServices()
      else gatt.close()
    }

    override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
      val characteristic = gatt.getService(SERVICE_UUID)?.getCharacteristic(ALERT_UUID)
      if (status == BluetoothGatt.GATT_SUCCESS && characteristic != null) gatt.readCharacteristic(characteristic)
      else gatt.close()
    }

    @Deprecated("Android callback retained for API compatibility")
    override fun onCharacteristicRead(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
      if (status == BluetoothGatt.GATT_SUCCESS) handleIncoming(characteristic.value, gatt.device)
      gatt.close()
    }

    override fun onCharacteristicRead(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
      if (status == BluetoothGatt.GATT_SUCCESS) handleIncoming(value, gatt.device)
      gatt.close()
    }
  }

  private fun handleIncoming(value: ByteArray?, device: BluetoothDevice) {
    if (value == null || value.isEmpty() || value.size > MAX_PAYLOAD_BYTES) return
    val hash = value.contentHashCode()
    if (!seenPayloads.add(hash)) return
    while (seenPayloads.size > 100) seenPayloads.remove(seenPayloads.first())
    val payload = value.toString(Charsets.UTF_8)
    val sink = eventSink
    if (sink != null) sink("onNearbyAlert", mapOf("payload" to payload, "receivedAt" to System.currentTimeMillis()))
    else showNearbyAlert()
  }

  private fun startScanning() {
    requireReady()
    if (scanning) return
    scanner = adapter.bluetoothLeScanner
    val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE_UUID)).build()
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build()
    scanner?.startScan(listOf(filter), settings, scanCallback)
    scanning = true
    eventSink?.invoke("onBleStateChanged", mapOf("state" to "poweredOn"))
  }

  private fun stopScanning() {
    if (hasRuntimePermissions()) scanner?.stopScan(scanCallback)
    scanning = false
  }

  private val advertiseCallback = object : AdvertiseCallback() {
    override fun onStartFailure(errorCode: Int) {
      broadcasting = false
      eventSink?.invoke("onBleStateChanged", mapOf("state" to "unknown", "error" to "advertise-$errorCode"))
    }
  }

  private val serverCallback = object : BluetoothGattServerCallback() {
    override fun onServiceAdded(status: Int, service: BluetoothGattService) {
      if (status == BluetoothGatt.GATT_SUCCESS && service.uuid == SERVICE_UUID && broadcasting) startAdvertisingService()
      else if (status != BluetoothGatt.GATT_SUCCESS) {
        broadcasting = false
        eventSink?.invoke("onBleStateChanged", mapOf("state" to "unknown", "error" to "gatt-service-$status"))
      }
    }

    override fun onCharacteristicReadRequest(device: BluetoothDevice, requestId: Int, offset: Int, characteristic: BluetoothGattCharacteristic) {
      if (characteristic.uuid != ALERT_UUID || offset > alertPayload.size) {
        gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_INVALID_OFFSET, offset, null)
        return
      }
      gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, alertPayload.copyOfRange(offset, alertPayload.size))
    }
  }

  private fun startBroadcasting(payload: String) {
    requireReady()
    val bytes = payload.toByteArray(Charsets.UTF_8)
    require(bytes.isNotEmpty() && bytes.size <= MAX_PAYLOAD_BYTES) { "Invalid BLE distress payload" }
    stopBroadcasting()
    alertPayload = bytes
    gattServer = bluetoothManager.openGattServer(this, serverCallback)
    val characteristic = BluetoothGattCharacteristic(ALERT_UUID, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ)
    val service = BluetoothGattService(SERVICE_UUID, BluetoothGattService.SERVICE_TYPE_PRIMARY)
    service.addCharacteristic(characteristic)
    advertiser = adapter.bluetoothLeAdvertiser
    check(advertiser != null) { "This phone cannot advertise BLE services" }
    broadcasting = true
    check(gattServer?.addService(service) == true) { "Could not publish the TrailGuard GATT service" }
    updateForeground("Broadcasting an unanswered TrailGuard safety alert")
  }

  private fun startAdvertisingService() {
    val settings = AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_POWER).setConnectable(true).setTimeout(0).build()
    val data = AdvertiseData.Builder().setIncludeDeviceName(false).addServiceUuid(ParcelUuid(SERVICE_UUID)).build()
    advertiser?.startAdvertising(settings, data, advertiseCallback)
  }

  private fun stopBroadcasting() {
    if (hasRuntimePermissions()) advertiser?.stopAdvertising(advertiseCallback)
    gattServer?.close()
    advertiser = null
    gattServer = null
    broadcasting = false
    alertPayload = ByteArray(0)
    if (scanning) updateForeground("TrailGuard nearby safety relay is active")
  }

  private fun stopIfIdle() {
    if (!scanning && !broadcasting) stopSelf()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(NotificationChannel("trailguard_ble", "TrailGuard safety relay", NotificationManager.IMPORTANCE_LOW))
      manager.createNotificationChannel(NotificationChannel("trailguard_nearby_alert", "Nearby safety alerts", NotificationManager.IMPORTANCE_HIGH))
    }
  }

  private fun launchIntent(): PendingIntent? = packageManager.getLaunchIntentForPackage(packageName)?.let {
    PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun serviceNotification(text: String) = NotificationCompat.Builder(this, "trailguard_ble")
    .setSmallIcon(applicationInfo.icon)
    .setContentTitle("TrailGuard safety monitoring")
    .setContentText(text)
    .setOngoing(true)
    .setContentIntent(launchIntent())
    .build()

  private fun updateForeground(text: String) {
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(5701, serviceNotification(text))
  }

  private fun showNearbyAlert() {
    val notification = NotificationCompat.Builder(this, "trailguard_nearby_alert")
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Nearby TrailGuard safety alert")
      .setContentText("A nearby trekker has not acknowledged repeated safety checks. Open TrailGuard for the last known location.")
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setAutoCancel(true)
      .setContentIntent(launchIntent())
      .build()
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(5702 + seenPayloads.size, notification)
  }

  override fun onDestroy() {
    stopScanning()
    stopBroadcasting()
    super.onDestroy()
  }
}
