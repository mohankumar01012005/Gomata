package com.gomata

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Sends entries that were written without internet, also when the app is closed. Android waits
 * for a connection, then this runs the "BackgroundSync" task in src/sync/background.ts.
 */
class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

  override suspend fun doWork(): Result =
      withContext(Dispatchers.Main) {
        val host = (applicationContext as? ReactApplication)?.reactHost ?: return@withContext Result.failure()
        val finished = withTimeoutOrNull(LIMIT_MS + 30_000) { runTask(ready(host)) }
        if (finished == null && runAttemptCount < 3) Result.retry() else Result.success()
      }

  /** JavaScript may have to start first: the app is usually closed. */
  private suspend fun ready(host: ReactHost): ReactContext =
      host.currentReactContext
          ?: suspendCancellableCoroutine { waiting ->
            val listener =
                object : ReactInstanceEventListener {
                  override fun onReactContextInitialized(context: ReactContext) {
                    host.removeReactInstanceEventListener(this)
                    if (waiting.isActive) waiting.resume(context)
                  }
                }
            host.addReactInstanceEventListener(listener)
            waiting.invokeOnCancellation { host.removeReactInstanceEventListener(listener) }
            host.start()
          }

  private suspend fun runTask(context: ReactContext) {
    val tasks = HeadlessJsTaskContext.getInstance(context)
    val done = CompletableDeferred<Unit>()
    var id = -1
    val listener =
        object : HeadlessJsTaskEventListener {
          override fun onHeadlessJsTaskStart(taskId: Int) = Unit

          override fun onHeadlessJsTaskFinish(taskId: Int) {
            if (taskId == id) done.complete(Unit)
          }
        }
    tasks.addTaskEventListener(listener)
    try {
      id = tasks.startTask(HeadlessJsTaskConfig("BackgroundSync", Arguments.createMap(), LIMIT_MS, true))
      done.await()
    } finally {
      tasks.removeTaskEventListener(listener)
    }
  }

  companion object {
    private const val LIMIT_MS = 120_000L

    /** Called when the farmer leaves the app. Replaces a run that was still waiting. */
    fun schedule(context: Context) {
      val work =
          OneTimeWorkRequestBuilder<SyncWorker>()
              .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
              .setInitialDelay(20, TimeUnit.SECONDS)
              .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 5, TimeUnit.MINUTES)
              .build()
      WorkManager.getInstance(context).enqueueUniqueWork("sync", ExistingWorkPolicy.REPLACE, work)
    }
  }
}
