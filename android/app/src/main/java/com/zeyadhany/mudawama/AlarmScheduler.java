package com.zeyadhany.mudawama;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * جدولة المنبهات على مستوى أندرويد نفسه، مش على مؤقّت جوه الويب فيو.
 * كل منبه بيتحفظ في SharedPreferences وبيتظبط بـ setAlarmClock، وده أقوى نوع منبه
 * في أندرويد: دقيق، وبيفوق من الـDoze، ومش بيعتمد على إن التطبيق شغال.
 * AlarmReceiver هو اللي بينشر الإشعار، فالتطبيق ممكن يكون مقفول خالص.
 */
public class AlarmScheduler {

    private static final String PREFS = "mudawama_alarms";
    private static final String KEY = "alarms";
    private static final String LOG = "log";

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static synchronized void save(Context ctx, JSONArray list) {
        prefs(ctx).edit().putString(KEY, list.toString()).apply();
    }

    public static synchronized JSONArray load(Context ctx) {
        String raw = prefs(ctx).getString(KEY, "[]");
        try {
            return new JSONArray(raw);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** سجل آخر محاولة جدولة: عشان كارت التشخيص يقول بالظبط حصل إيه. */
    public static synchronized void log(Context ctx, String from, int armed, long next, String note) {
        try {
            JSONObject o = new JSONObject();
            o.put("at", System.currentTimeMillis());
            o.put("from", from);
            o.put("armed", armed);
            o.put("next", next);
            o.put("note", note == null ? "" : note);
            prefs(ctx).edit().putString(LOG, o.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONObject lastLog(Context ctx) {
        try {
            String raw = prefs(ctx).getString(LOG, "");
            if (raw == null || raw.isEmpty()) return new JSONObject();
            return new JSONObject(raw);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public static boolean canExact(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private static PendingIntent pending(Context ctx, int id, long at, String title, String body, String channel) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        i.putExtra("id", id);
        i.putExtra("at", at);
        i.putExtra("title", title);
        i.putExtra("body", body);
        i.putExtra("channel", channel);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, id, i, flags);
    }

    /** أقرب وقت يقدر النظام يفتح بيه التطبيق لما يدوس على الإشعار. */
    private static PendingIntent showIntent(Context ctx) {
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, 9001, open, flags);
    }

    /** بيرجع [عدد اللي اتظبط, وقت أقرب منبه]. */
    public static long[] armAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return new long[]{0, 0};
        JSONArray list = load(ctx);
        long now = System.currentTimeMillis();
        int armed = 0;
        long next = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            int id = o.optInt("id", 0);
            if (id == 0 || at <= now + 500) continue;
            arm(ctx, am, id, at, o.optString("title", "مُداومة"), o.optString("body", ""), o.optString("channel", NotifyBridge.CHANNEL_ID));
            armed++;
            if (next == 0 || at < next) next = at;
        }
        return new long[]{armed, next};
    }

    public static void arm(Context ctx, AlarmManager am, int id, long at, String title, String body, String channel) {
        PendingIntent pi = pending(ctx, id, at, title, body, channel);
        try {
            if (canExact(ctx)) {
                // منبه ساعة: دقيق ومش بيتأثر بالـDoze ولا بترشيد البطارية
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showIntent(ctx)), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /** عدد المنبهات اللي فعلاً موجودة في النظام (مش المخزّنة بس). */
    public static int countInOs(Context ctx) {
        JSONArray list = load(ctx);
        long now = System.currentTimeMillis();
        int count = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            int id = o.optInt("id", 0);
            if (id == 0 || at <= now) continue;
            Intent probe = new Intent(ctx, AlarmReceiver.class);
            int flags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, id, probe, flags);
            if (pi != null) count++;
        }
        return count;
    }

    public static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        JSONArray list = load(ctx);
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            int id = o.optInt("id", 0);
            if (id == 0) continue;
            PendingIntent pi = pending(ctx, id, 0, "", "", NotifyBridge.CHANNEL_ID);
            if (am != null) am.cancel(pi);
            pi.cancel();
        }
        save(ctx, new JSONArray());
    }

    /** بعد ما المنبه ينشر إشعاره بنشيله من المخزون عشان مايتجدولش تاني بعد الريستارت. */
    public static synchronized void remove(Context ctx, int id) {
        JSONArray list = load(ctx);
        JSONArray out = new JSONArray();
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            if (o.optInt("id", 0) == id) continue;
            out.put(o);
        }
        save(ctx, out);
    }
}
