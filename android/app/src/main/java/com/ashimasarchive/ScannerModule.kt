package com.ashimasarchive

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ScannerModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    override fun getName(): String {
        return "ScannerModule"
    }

    @ReactMethod
    fun scanBarcode(promise: Promise) {
        // Simple mock or camera scanner bridge
        promise.resolve("9780143127741") // Standard test ISBN
    }
}
