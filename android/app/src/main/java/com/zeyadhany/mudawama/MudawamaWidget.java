package com.zeyadhany.mudawama;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * ودجت الشاشة الرئيسية: حلقة تقدّم اليوم، عدد العادات الفاضلة، والصلاة الجاية
 * بعدّاد تنازلي حيّ. الحجم الصغير (2×2) بيوري الحلقة والرقم، والعريض (4×2)
 * بيضيف الصلاة الجاية والعدّاد. الضغط بيفتح التطبيق على النهاردة.
 */
public class MudawamaWidget extends AppWidgetProvider {

    public static final String ACTION_TICK = "com.zeyadhany.mudawama.WIDGET_TICK";

    private static final int TRACK = Color.parseColor("#1B2A25");
    private static final int BRAND = Color.parseColor("#34d399");

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, build(context, manager, id));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, build(context, manager, id));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_TICK.equals(intent.getAction())) refreshAll(context);
    }

    public static void refreshAll(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        ComponentName name = new ComponentName(ctx, MudawamaWidget.class);
        for (int id : manager.getAppWidgetIds(name)) manager.updateAppWidget(id, build(ctx, manager, id));
    }

    private static boolean isSmall(AppWidgetManager manager, int id) {
        Bundle opts = manager.getAppWidgetOptions(id);
        int minWidth = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        return minWidth > 0 && minWidth < 200;
    }

    private static RemoteViews build(Context ctx, AppWidgetManager manager, int id) {
        boolean small = isSmall(manager, id);
        RemoteViews v = new RemoteViews(ctx.getPackageName(),
                small ? R.layout.widget_mudawama_small : R.layout.widget_mudawama_wide);

        SharedPreferences sp = ctx.getSharedPreferences(WidgetBridge.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("data", null);

        int done = 0;
        int total = 0;
        int left = 0;
        String nextLabel = "";
        String nextTime = "";
        long nextAt = 0L;
        if (raw != null) {
            try {
                JSONObject o = new JSONObject(raw);
                done = o.optInt("done", 0);
                total = o.optInt("total", 0);
                left = o.optInt("left", Math.max(0, total - done));
                nextLabel = o.optString("nextLabel", "");
                nextTime = o.optString("nextTime", "");
                nextAt = o.optLong("nextAt", 0L);
            } catch (Exception ignored) {
                // بيانات قديمة أو تالفة: بنعرض الحالة الافتراضية
            }
        }
        if (left <= 0 && total > 0) left = Math.max(0, total - done);

        v.setImageViewBitmap(R.id.widget_ring, ring(done, total));

        if (small) {
            v.setTextViewText(R.id.widget_done, total > 0 ? String.valueOf(done) : "—");
            v.setTextViewText(R.id.widget_total, total > 0 ? "من " + total : "افتح مُداومة");
            v.setTextViewText(R.id.widget_next,
                    nextLabel.isEmpty() ? "افتح مُداومة" : (nextTime.isEmpty() ? nextLabel : nextLabel + " · " + nextTime));
        } else {
            v.setTextViewText(R.id.widget_done, total > 0 ? String.valueOf(done) : "—");
            v.setTextViewText(R.id.widget_total, total > 0 ? "من " + total : "");
            v.setTextViewText(R.id.widget_left, left > 0 ? "فاضل " + left + " عادات النهاردة" : "خلصت النهاردة كلها");
            v.setTextViewText(R.id.widget_next_name, nextLabel.isEmpty() ? "افتح مُداومة" : nextLabel);
            v.setTextViewText(R.id.widget_next_time, nextTime);

            long msLeft = nextAt > 0 ? nextAt - System.currentTimeMillis() : 0L;
            if (msLeft > 0) {
                v.setViewVisibility(R.id.widget_countdown, android.view.View.VISIBLE);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    v.setChronometerCountDown(R.id.widget_countdown, true);
                }
                v.setChronometer(R.id.widget_countdown, SystemClock.elapsedRealtime() + msLeft, null, true);
            } else {
                v.setViewVisibility(R.id.widget_countdown, android.view.View.GONE);
            }
            scheduleTick(ctx, nextAt);
        }

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("route", "today");
        PendingIntent pi = PendingIntent.getActivity(
                ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, pi);
        return v;
    }

    /** إعادة رسم الودجت لحظة ما الصلاة الجاية تدخل، من غير ما نفتح التطبيق. */
    private static void scheduleTick(Context ctx, long at) {
        if (at <= 0) return;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            Intent intent = new Intent(ctx, MudawamaWidget.class);
            intent.setAction(ACTION_TICK);
            PendingIntent pi = PendingIntent.getBroadcast(
                    ctx, 7, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.set(AlarmManager.RTC, at + 1000L, pi);
        } catch (Exception ignored) {
            // لو المنبه اتمنع، الودجت هتتحدث في التحديث الدوري أو لما التطبيق يتفتح
        }
    }

    /** حلقة التقدّم: قوس فاضي + قوس إمارلد بنسبة اليوم. */
    private static Bitmap ring(int done, int total) {
        int size = 216;
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float stroke = 20f;
        RectF box = new RectF(stroke, stroke, size - stroke, size - stroke);

        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        track.setColor(TRACK);
        c.drawArc(box, 0f, 360f, false, track);

        float ratio = total > 0 ? Math.min(1f, (float) done / (float) total) : 0f;
        if (ratio > 0f) {
            Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
            arc.setStyle(Paint.Style.STROKE);
            arc.setStrokeWidth(stroke);
            arc.setStrokeCap(Paint.Cap.ROUND);
            arc.setColor(BRAND);
            c.drawArc(box, -90f, 360f * ratio, false, arc);
        }
        return bmp;
    }
}
