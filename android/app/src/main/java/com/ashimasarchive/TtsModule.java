package com.ashimasarchive;

import android.speech.tts.TextToSpeech;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import java.util.Locale;

public class TtsModule extends ReactContextBaseJavaModule implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private boolean isInitialized = false;

    public TtsModule(ReactApplicationContext reactContext) {
        super(reactContext);
        tts = new TextToSpeech(reactContext, this);
    }

    @Override
    public String getName() {
        return "TtsModule";
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS) {
            tts.setLanguage(Locale.US);
            isInitialized = true;
        }
    }

    @ReactMethod
    public void speak(String text, Promise promise) {
        if (!isInitialized) {
            promise.reject("TTS_NOT_READY", "TTS engine not initialized");
            return;
        }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "AshimasArchiveTTS");
        promise.resolve(true);
    }

    @ReactMethod
    public void stop(Promise promise) {
        if (tts != null) {
            tts.stop();
        }
        promise.resolve(true);
    }
}
