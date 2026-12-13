package com.kshan.journal

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

class KshanWidgetProvider : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_NEXT) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      prefs.edit().putInt(OFFSET, prefs.getInt(OFFSET, 0) + 1).apply()
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, KshanWidgetProvider::class.java))
      for (id in ids) update(context, manager, id)
      return
    }
    super.onReceive(context, intent)
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) {
      update(context, manager, id)
    }
  }

  companion object {
    const val PREFS = "kshan_widget"
    const val ACTION_NEXT = "com.kshan.journal.NEXT_VERSE"
    const val OFFSET = "offset"
    const val PUBLISHED_AT = "publishedAt"
    private const val ROTATION_MS = (3.5 * 60 * 60 * 1000).toLong()

    fun update(context: Context, manager: AppWidgetManager, id: Int) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val raw = prefs.getString("today", null)
      val json = if (raw != null) JSONObject(raw) else JSONObject()
      val cluster = json.optJSONArray("cluster") ?: JSONArray()
      val item = current(prefs, cluster, json)
      val views = RemoteViews(context.packageName, R.layout.kshan_widget)
      views.setTextViewText(R.id.citation, item.optString("citation", "Bhagavad Gita"))
      views.setTextViewText(R.id.takeaway, item.optString("takeaway", "One quiet minute is enough to begin."))
      val count = if (cluster.length() > 0) cluster.length() else 1
      val shown = shownIndex(prefs, count)
      views.setTextViewText(R.id.next_verse, "Next verse (${shown + 1}/$count)")
      val launch = PendingIntent.getActivity(
        context,
        0,
        context.packageManager.getLaunchIntentForPackage(context.packageName),
        PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, launch)
      val next = Intent(context, KshanWidgetProvider::class.java).apply { action = ACTION_NEXT }
      val nextPending = PendingIntent.getBroadcast(
        context,
        1,
        next,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.next_verse, nextPending)
      manager.updateAppWidget(id, views)
    }

    private fun shownIndex(prefs: android.content.SharedPreferences, count: Int): Int {
      if (count <= 0) return 0
      val published = prefs.getLong(PUBLISHED_AT, System.currentTimeMillis())
      val elapsed = ((System.currentTimeMillis() - published) / ROTATION_MS).toInt()
      return Math.floorMod(elapsed + prefs.getInt(OFFSET, 0), count)
    }

    private fun current(prefs: android.content.SharedPreferences, cluster: JSONArray, root: JSONObject): JSONObject {
      if (cluster.length() == 0) return root
      return cluster.optJSONObject(shownIndex(prefs, cluster.length())) ?: root
    }
  }
}
