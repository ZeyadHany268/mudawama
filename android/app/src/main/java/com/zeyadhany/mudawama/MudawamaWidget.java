package com.zeyadhany.mudawama;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** ودجت الشاشة الرئيسية: حلقة اليوم + الصلاة الجاية، وبتتحدث لما تفتح التطبيق أو تعلّم عادة. */
public class MudawamaWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, build(context));
    }

    public static void refreshAll(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        ComponentName name = new ComponentName(ctx, MudawamaWidget.class);
        int[] ids = manager.getAppWidgetIds(name);
        for (int id : ids) manager.updateAppWidget(id, build(ctx));
    }

    private static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_mudawama);
        SharedPreferences sp = ctx.getSharedPreferences(WidgetBridge.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("data", null);

        int done = 0;
        int total = 0;
        String next = "";
        String nextTime = "";
        if (raw != null) {
            try {
                JSONObject o = new JSONObject(raw);
                done = o.optInt("done", 0);
                total = o.optInt("total", 0);
                next = o.optString("next", "");
                nextTime = o.optString("nextTime", "");
            } catch (Exception ignored) {
                // بيانات قديمة أو تالفة: بنعرض الحالة الافتراضية
            }
        }

        v.setTextViewText(R.id.widget_progress_text, done + " / " + total);
        v.setProgressBar(R.id.widget_progress, Math.max(1, total), done, false);
        v.setTextViewText(R.id.widget_next_name, next.isEmpty() ? "افتح مُداومة" : next);
        v.setTextViewText(R.id.widget_next_time, nextTime);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, pi);
        return v;
    }
}
