package com.zeyadhany.mudawama;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * أندرويد بيمسح كل المنبهات بعد الريستارت. هنا بنرجّعها من المخزون، وكمان لما
 * التطبيق يتحدّث أو الوقت/المنطقة الزمنية تتغير.
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        AlarmScheduler.armAll(ctx);
    }
}
