package com.zeyadhany.mudawama;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import org.json.JSONArray;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * تشخيص الإشعارات: قناة الأذان بتتعمل من أول ما التطبيق يفتح، وفيه زرار بيبعت إشعار تجريبي
 * بعد ١٠ ثواني بالمظبوط (setExactAndAllowWhileIdle) على نفس القناة اللي التذكيرات بتستخدمها.
 */
@CapacitorPlugin(name = "NotifyDiag")
public class NotifyBridge extends Plugin {

    public static final String CHANNEL_ID = "adhan-v2";
    public static final String CHANNEL_NAME = "الأذان";
    /** قناة التنبيه اللي قبل الأذان — من غير صوت. */
    public static final String HEADS_UP_CHANNEL_ID = "adhan-soon-v2";

    /** بتتعمل مرة واحدة من غير ما نلمس قناة موجودة، عشان الصوت ما يتغيّرش لو المستخدم ظبطه. */
    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("أذان الصلوات الخمس");
        channel.enableVibration(true);
        int soundId = ctx.getResources().getIdentifier("adhan", "raw", ctx.getPackageName());
        if (soundId != 0) {
            Uri sound = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + soundId);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(sound, attrs);
        }
        nm.createNotificationChannel(channel);

        if (nm.getNotificationChannel(HEADS_UP_CHANNEL_ID) == null) {
            NotificationChannel soon = new NotificationChannel(HEADS_UP_CHANNEL_ID, "تنبيه قبل الأذان", NotificationManager.IMPORTANCE_HIGH);
            soon.setDescription("تنبيه قبل الأذان بخمس أو عشر دقايق");
            soon.enableVibration(true);
            nm.createNotificationChannel(soon);
        }
    }

    private boolean notificationsAllowed() {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean granted = ContextCompat.checkSelfPermission(ctx, "android.permission.POST_NOTIFICATIONS")
                    == PackageManager.PERMISSION_GRANTED;
            if (!granted) return false;
        }
        return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
    }

    private boolean exactAllowed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private boolean channelExists() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.getNotificationChannel(CHANNEL_ID) != null;
    }

    private JSObject statusObject() {
        JSObject out = new JSObject();
        out.put("notifications", notificationsAllowed());
        out.put("exact", exactAllowed());
        out.put("channel", channelExists());
        out.put("sdk", Build.VERSION.SDK_INT);
        out.put("manufacturer", Build.MANUFACTURER);
        out.put("model", Build.MODEL);
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        boolean ignoring = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        out.put("batteryExempt", ignoring);
        return out;
    }

    @PluginMethod
    public void status(PluginCall call) {
        ensureChannel(getContext());
        call.resolve(statusObject());
    }

    /** إشعار تجريبي بعد عدد ثواني محدد — بنفس مسار المنبه الحقيقي بالظبط. */
    @PluginMethod
    public void test(PluginCall call) {
        Context ctx = getContext();
        ensureChannel(ctx);
        int seconds = call.getInt("seconds", 10);
        if (seconds < 1) seconds = 1;

        if (!notificationsAllowed()) {
            JSObject out = statusObject();
            out.put("scheduled", false);
            out.put("reason", "notifications");
            call.resolve(out);
            return;
        }

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            JSObject out = statusObject();
            out.put("scheduled", false);
            out.put("reason", "alarm");
            call.resolve(out);
            return;
        }

        long at = System.currentTimeMillis() + seconds * 1000L;
        AlarmScheduler.arm(ctx, am, 4242, at, "مُداومة",
                "إشعار تجريبي — لو وصلك والتطبيق مقفول يبقى المنبه شغال ✓", CHANNEL_ID);

        JSObject out = statusObject();
        out.put("scheduled", true);
        out.put("exactUsed", AlarmScheduler.canExact(ctx));
        out.put("seconds", seconds);
        call.resolve(out);
    }

    /** إعدادات النظام بتاعة التطبيق نفسه — للمستخدم اللي رفض إذن الإشعارات. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Context ctx = getContext();
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallback.setData(Uri.parse("package:" + ctx.getPackageName()));
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
        }
        call.resolve();
    }

    /** جدولة قائمة منبهات جاية من الويب: {id, at (ms), title, body, channel}. */
    @PluginMethod
    public void schedule(PluginCall call) {
        Context ctx = getContext();
        ensureChannel(ctx);
        JSONArray list = call.getArray("alarms");
        if (list == null) list = new JSONArray();
        // القايمة الجديدة جاهزة في إيدينا، فمسح القديمة آمن: بيمنع منبه اتقفل
        // من إنه يفضل متسلّح من الجدولة اللي قبلها.
        AlarmScheduler.cancelAll(ctx);
        AlarmScheduler.save(ctx, list);
        long[] res = AlarmScheduler.armAll(ctx);
        AlarmScheduler.log(ctx, "app", (int) res[0], res[1], "");
        AlarmKeeperWorker.ensureScheduled(ctx);
        JSObject out = statusObject();
        out.put("armed", res[0]);
        out.put("nextAt", res[1]);
        out.put("exactUsed", AlarmScheduler.canExact(ctx));
        call.resolve(out);
    }

    /** تسجيل سبب فشل الجدولة عشان يظهر في الكارت بدل ما يفضل سر. */
    @PluginMethod
    public void log(PluginCall call) {
        AlarmScheduler.log(getContext(), "js", 0, 0, call.getString("note", ""));
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        AlarmScheduler.cancelAll(getContext());
        call.resolve();
    }

    /** تشخيص كامل: إذن الإشعارات، المنبهات الدقيقة، استثناء البطارية، وعدد المنبهات المتظبطة. */
    @PluginMethod
    public void diag(PluginCall call) {
        Context ctx = getContext();
        ensureChannel(ctx);
        JSObject out = statusObject();
        JSONArray list = AlarmScheduler.load(ctx);
        long now = System.currentTimeMillis();
        int future = 0;
        long next = 0;
        for (int i = 0; i < list.length(); i++) {
            org.json.JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            if (at <= now) continue;
            future++;
            if (next == 0 || at < next) next = at;
        }
        out.put("armed", future);
        out.put("stored", list.length());
        out.put("osArmed", AlarmScheduler.countInOs(ctx));
        out.put("nextAt", next);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean sound = false;
        int importance = -1;
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = nm.getNotificationChannel(CHANNEL_ID);
            if (ch != null) {
                sound = ch.getSound() != null;
                importance = ch.getImportance();
            }
        }
        out.put("channelSound", sound);
        out.put("channelImportance", importance);
        org.json.JSONObject log = AlarmScheduler.lastLog(ctx);
        out.put("lastAt", log.optLong("at", 0));
        out.put("lastArmed", log.optInt("armed", 0));
        out.put("lastFrom", log.optString("from", ""));
        out.put("lastNote", log.optString("note", ""));
        call.resolve(out);
    }

    /** استثناء من ترشيد البطارية — من غيره أندرويد بيأجّل المنبهات على أجهزة كتير. */
    @PluginMethod
    public void openBattery(PluginCall call) {
        Context ctx = getContext();
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        if (pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        intent.setData(Uri.parse("package:" + ctx.getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    /**
     * شاشة «التشغيل التلقائي» عند الشركات (شاومي، أوبو، فيفو، هواوي، سامسونج).
     * من غيرها بعض الأجهزة بتقتل التطبيق ومنبهاته بعد شوية.
     */
    @PluginMethod
    public void openAutostart(PluginCall call) {
        Context ctx = getContext();
        String[][] targets = new String[][]{
                {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
                {"com.letv.android.letvsafe", "com.letv.android.letvsafe.AutobootManageActivity"},
                {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
                {"com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                {"com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"},
                {"com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"},
                {"com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"},
                {"com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"},
                {"com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"},
                {"com.samsung.android.sm", "com.samsung.android.sm.ui.battery.BatteryActivity"}
        };
        for (String[] t : targets) {
            try {
                Intent i = new Intent();
                i.setClassName(t[0], t[1]);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (ctx.getPackageManager().resolveActivity(i, 0) != null) {
                    ctx.startActivity(i);
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {
            }
        }
        Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        details.setData(Uri.parse("package:" + ctx.getPackageName()));
        details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(details);
        } catch (Exception ignored) {
        }
        call.resolve();
    }
}
