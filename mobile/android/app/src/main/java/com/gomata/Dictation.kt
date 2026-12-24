package com.gomata

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext

/**
 * Writes down what the farmer says, with the speech window of the phone. That window listens, not
 * our app, so no microphone permission is needed.
 */
class Dictation(private val context: ReactApplicationContext) : BaseActivityEventListener() {

  private var waiting: Promise? = null

  init {
    context.addActivityEventListener(this)
  }

  fun start(language: String, prompt: String, promise: Promise) {
    val activity = context.currentActivity
    if (activity == null || waiting != null) {
      promise.resolve(null)
      return
    }
    val intent =
        Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
    waiting = promise
    try {
      activity.startActivityForResult(intent, REQUEST)
    } catch (_: ActivityNotFoundException) {
      waiting = null
      promise.reject("no_dictation", "This phone has no speech recognition")
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST) return
    val words = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
    waiting?.resolve(if (resultCode == Activity.RESULT_OK) words else null)
    waiting = null
  }

  fun close() {
    context.removeActivityEventListener(this)
    waiting?.resolve(null)
    waiting = null
  }

  private companion object {
    const val REQUEST = 7345
  }
}
