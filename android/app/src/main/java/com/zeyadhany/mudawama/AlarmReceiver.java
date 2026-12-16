package com.zeyadhany.mudawama;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * بيستقبل المنبه من أندرويد وينشر الإشعار. مابيحتاجش الويب فيو ولا التطبيق يبقى شغال:
 * أندرويد بيصحّي العملية دي لوحدها في معاد الصلاة حتى لو التطبيق اتقفل أو الشاشة نايمة.
 */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        int id = intent.getIntExtra("id", 0);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String channel = intent.getStringExtra("channel");
        if (channel == null) channel = NotifyBridge.CHANNEL_ID;
        if (title == null) title = "مُداومة";
        if (body == null) body = "";
        NotifyBridge.ensureChannel(ctx);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent content = PendingIntent.getActivity(ctx, 9100 + id, open, flags);

        int icon = ctx.getResources().getIdentifier("ic_stat_mudawama", "drawable", ctx.getPackageName());
        if (icon == 0) icon = android.R.drawable.ic_popup_reminder;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channel)
                .setSmallIcon(icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setContentIntent(content);

        try {
            NotificationManagerCompat.from(ctx).notify(id == 0 ? 9999 : id, builder.build());
        } catch (SecurityException e) {
            // إذن الإشعارات مقفول — مفيش حاجة نقدر نعملها من هنا
        }
        if (id != 0) AlarmScheduler.remove(ctx, id);
    }
}
