package expo.modules.trailguardble

import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrailguardBleModule : Module() {
  private fun context(): Context = appContext.reactContext
    ?: throw IllegalStateException("React context is unavailable")

  private fun dispatch(action: String, payload: String? = null) {
    val intent = Intent(context(), TrailguardBleService::class.java).setAction(action)
    payload?.let { intent.putExtra(TrailguardBleService.EXTRA_PAYLOAD, it) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context().startForegroundService(intent)
    else context().startService(intent)
  }

  override fun definition() = ModuleDefinition {
    Name("TrailguardBle")

    Events("onNearbyAlert", "onBleStateChanged")

    OnCreate {
      TrailguardBleService.eventSink = { name, payload -> sendEvent(name, payload) }
    }

    OnDestroy {
      TrailguardBleService.eventSink = null
    }

    AsyncFunction("getStateAsync") {
      val manager = context().getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
      val adapter = manager?.adapter ?: return@AsyncFunction "unsupported"
      if (adapter.isEnabled) "poweredOn" else "poweredOff"
    }

    AsyncFunction("startScanningAsync") {
      dispatch(TrailguardBleService.ACTION_START_SCAN)
    }

    AsyncFunction("stopScanningAsync") {
      dispatch(TrailguardBleService.ACTION_STOP_SCAN)
    }

    AsyncFunction("startBroadcastingAsync") { payload: String ->
      require(payload.toByteArray(Charsets.UTF_8).size <= TrailguardBleService.MAX_PAYLOAD_BYTES) {
        "BLE distress payload is too large"
      }
      dispatch(TrailguardBleService.ACTION_START_BROADCAST, payload)
    }

    AsyncFunction("stopBroadcastingAsync") {
      dispatch(TrailguardBleService.ACTION_STOP_BROADCAST)
    }
  }
}
