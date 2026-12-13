package expo.modules.kshanwidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KshanWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KshanWidget")

    Function("setToday") { json: String ->
      val context = appContext.reactContext ?: return@Function
      context
        .getSharedPreferences("kshan_widget", Context.MODE_PRIVATE)
        .edit()
        .putString("today", json)
        .putInt("offset", 0)
        .putLong("publishedAt", System.currentTimeMillis())
        .apply()

      val component = ComponentName(context.packageName, "com.kshan.journal.KshanWidgetProvider")
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(component)
      if (ids.isNotEmpty()) {
        val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
          setComponent(component)
          putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        }
        context.sendBroadcast(intent)
      }
    }
  }
}
