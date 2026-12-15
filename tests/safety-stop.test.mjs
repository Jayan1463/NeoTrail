import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.cjs';
let bluetoothCalls=0;
const monitor=loadCore('src/services/safety/tripSafetyMonitor.ts',{
 '@react-native-async-storage/async-storage':{getItem:async()=>null,removeItem:async()=>{},setItem:async()=>{}},
 'expo-location':{hasStartedLocationUpdatesAsync:async()=>false},
 'expo-notifications':{DEFAULT_ACTION_IDENTIFIER:'default'},
 '../ble/bleRelay':{bleRelay:{stopBroadcastingAsync:async()=>{bluetoothCalls++;},stopReceivingAsync:async()=>{bluetoothCalls++;}}},
 './notificationService':{cancelSafetyNotifications:async()=>{},SAFETY_ACTIONS:{OK:'ok',HELP:'help',REST:'rest'}},
});
test('ending a recording with no safety session does not initialize Bluetooth',async()=>{
 await monitor.stopTripSafetyMonitoring();assert.equal(bluetoothCalls,0);
});
