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
import android.provider.Settings;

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

    public static final String CHANNEL_ID = "adhan";
    public static final String CHANNEL_NAME = "الأذان";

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
        return out;
    }

    @PluginMethod
    public void status(PluginCall call) {
        ensureChannel(getContext());
        call.resolve(statusObject());
    }

    /** إشعار تجريبي بعد عدد ثواني محدد، بنفس القناة وبنفس طريقة التذكيرات. */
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

        Intent intent = new Intent(ctx, TestNotifyReceiver.class);
        intent.putExtra("channel", CHANNEL_ID);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 4242, intent, flags);

        long at = System.currentTimeMillis() + seconds * 1000L;
        boolean exact = exactAllowed();
        try {
            if (exact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            exact = false;
        }

        JSObject out = statusObject();
        out.put("scheduled", true);
        out.put("exactUsed", exact);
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
}
