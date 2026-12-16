package com.zeyadhany.mudawama;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/**
 * شبكة أمان: كل ربع ساعة بيمر على المنبهات المخزّنة ويعيد تسليحها.
 * لو منبه ضاع (ريستارت، ترشيد بطارية، قتل للعملية) بيرجع من غير ما المستخدم يفتح التطبيق.
 * ولو المخزون فاضي بيسجّل ده في السجل اللي بيظهر في كارت التشخيص.
 */
public class AlarmKeeperWorker extends Worker {

    private static final String UNIQUE = "mudawama-alarms";

    public AlarmKeeperWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void ensureScheduled(Context ctx) {
        try {
            PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(AlarmKeeperWorker.class, 15, TimeUnit.MINUTES)
                    .build();
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(UNIQUE, ExistingPeriodicWorkPolicy.KEEP, request);
        } catch (Exception ignored) {
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        NotifyBridge.ensureChannel(ctx);
        JSONArray list = AlarmScheduler.load(ctx);
        long now = System.currentTimeMillis();
        int future = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            if (o.optLong("at", 0) > now) future++;
        }
        long[] res = AlarmScheduler.armAll(ctx);
        AlarmScheduler.log(ctx, "keeper", (int) res[0], res[1], future == 0 ? "مفيش منبهات مخزّنة" : "");
        return Result.success();
    }
}
