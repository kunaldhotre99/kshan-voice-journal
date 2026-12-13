package com.kshan.journal

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject

class KshanWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) {
      update(context, manager, id)
    }
  }

  companion object {
    fun update(context: Context, manager: AppWidgetManager, id: Int) {
      val prefs = context.getSharedPreferences("kshan_widget", Context.MODE_PRIVATE)
      val raw = prefs.getString("today", null)
      val json = if (raw != null) JSONObject(raw) else JSONObject()
      val views = RemoteViews(context.packageName, R.layout.kshan_widget)
      views.setTextViewText(R.id.citation, json.optString("citation", "Bhagavad Gita"))
      views.setTextViewText(R.id.takeaway, json.optString("takeaway", "One quiet minute is enough to begin."))
      val launch = PendingIntent.getActivity(
        context,
        0,
        context.packageManager.getLaunchIntentForPackage(context.packageName),
        PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, launch)
      manager.updateAppWidget(id, views)
    }
  }
}
