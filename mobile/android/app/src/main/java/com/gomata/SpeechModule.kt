package com.gomata

import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.gomata.specs.NativeSpeechSpec
import java.util.Locale

/** Reads help texts aloud with the voice of the phone. See src/specs/NativeSpeech.ts. */
class SpeechModule(context: ReactApplicationContext) : NativeSpeechSpec(context) {

  private class Request(val id: String, val text: String, val language: String, val promise: Promise)

  private var engine: TextToSpeech? = null
  private var ready = false

  /** The engine could not start. Without any voice engine Android says so before it is created. */
  private var broken = false
  private var current: Request? = null
  private var count = 0
  private val dictation by lazy { Dictation(context) }

  @Synchronized
  override fun speak(text: String, language: String, promise: Promise) {
    finish(current?.id) // only one text at a time
    val request = Request("speech-${++count}", text, language, promise)
    current = request
    if (broken) { // the farmer may have installed a voice since then
      engine?.shutdown()
      engine = null
      broken = false
    }
    // The voice engine takes a moment to start, so it does that at the first use, not with the app.
    if (engine == null) {
      engine = TextToSpeech(reactApplicationContext) { status -> started(status) }
    } else if (ready) {
      play(request)
    }
  }

  @Synchronized
  override fun stop() {
    if (ready) engine?.stop()
    finish(current?.id)
  }

  override fun dictate(language: String, prompt: String, promise: Promise) {
    UiThreadUtil.runOnUiThread { dictation.start(language, prompt, promise) }
  }

  @Synchronized
  override fun invalidate() {
    UiThreadUtil.runOnUiThread { dictation.close() }
    finish(current?.id)
    engine?.shutdown()
    engine = null
    ready = false
    super.invalidate()
  }

  @Synchronized
  private fun started(status: Int) {
    if (status != TextToSpeech.SUCCESS) {
      broken = true
      fail(current?.id)
      return
    }
    ready = true
    engine?.setSpeechRate(0.9f)
    engine?.setOnUtteranceProgressListener(
        object : UtteranceProgressListener() {
          override fun onStart(id: String) = Unit

          override fun onDone(id: String) = finish(id)

          override fun onStop(id: String, interrupted: Boolean) = finish(id)

          @Deprecated("Deprecated in Java") override fun onError(id: String) = fail(id)

          override fun onError(id: String, code: Int) = fail(id)
        }
    )
    current?.let { play(it) }
  }

  private fun play(request: Request) {
    val voice = engine ?: return
    if (voice.setLanguage(Locale.forLanguageTag(request.language)) < TextToSpeech.LANG_AVAILABLE) {
      fail(request.id)
    } else if (
        voice.speak(request.text, TextToSpeech.QUEUE_FLUSH, Bundle(), request.id) != TextToSpeech.SUCCESS
    ) {
      fail(request.id)
    }
  }

  @Synchronized
  private fun finish(id: String?) {
    current?.takeIf { it.id == id }?.let {
      current = null
      it.promise.resolve(null)
    }
  }

  @Synchronized
  private fun fail(id: String?) {
    current?.takeIf { it.id == id }?.let {
      current = null
      it.promise.reject("no_voice", "The phone cannot read this language aloud")
    }
  }
}

class SpeechPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == NativeSpeechSpec.NAME) SpeechModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        NativeSpeechSpec.NAME to
            ReactModuleInfo(
                name = NativeSpeechSpec.NAME,
                className = NativeSpeechSpec.NAME,
                canOverrideExistingModule = false,
                needsEagerInit = false,
                isCxxModule = false,
                isTurboModule = true,
            )
    )
  }
}
