package com.zeyadhany.mudawama;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/**
 * رفع التغييرات والبيانات في الخلفية. بيشتغل لما يكون فيه نت، وبيقدر يجدّد التوكن بنفسه،
 * فالتغيير اللي اتعمل والتطبيق مقفول بيوصل للسيرفر من غير ما المستخدم يفتح حاجة.
 */
public class SyncWorker extends Worker {
    private static final String UNIQUE = "mudawama-sync";

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    private static Constraints netConstraints() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    public static void schedule(Context ctx) {
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(SyncWorker.class, 30, TimeUnit.MINUTES)
                .setConstraints(netConstraints())
                .build();
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(UNIQUE, ExistingPeriodicWorkPolicy.KEEP, request);
    }

    public static void flushNow(Context ctx) {
        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(SyncWorker.class)
                .setConstraints(netConstraints())
                .build();
        WorkManager.getInstance(ctx).enqueue(request);
    }

    public static void cancel(Context ctx) {
        WorkManager.getInstance(ctx).cancelUniqueWork(UNIQUE);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences sp = ctx.getSharedPreferences(SyncBridge.PREFS, Context.MODE_PRIVATE);
        String url = sp.getString("url", "");
        String key = sp.getString("anonKey", "");
        String token = sp.getString("token", "");
        if (url.isEmpty() || key.isEmpty() || token.isEmpty()) return Result.success();

        // نسخة كاملة كل مرة، فالرفع بيكمّل أي تغيير محلي حتى لو الويب مقفول
        String snapshot = sp.getString("snapshot", "");
        if (snapshot.isEmpty()) return Result.success();

        try {
            JSONObject snap = new JSONObject(snapshot);
            JSONArray habits = snap.optJSONArray("habits");
            JSONArray entries = snap.optJSONArray("entries");
            JSONArray quran = snap.optJSONArray("quran");

            int status = post(url + "/rest/v1/habits?on_conflict=id", key, token, habits);
            if (status == 401) {
                token = refreshToken(url, key, sp);
                if (token == null) return Result.retry();
                status = post(url + "/rest/v1/habits?on_conflict=id", key, token, habits);
            }
            if (status >= 500 || status == 429) return Result.retry();

            post(url + "/rest/v1/entries?on_conflict=id", key, token, entries);
            if (quran != null && quran.length() > 0) {
                post(url + "/rest/v1/quran_progress?on_conflict=user_id", key, token, quran);
            }
            sp.edit().putBoolean("dirty", false).apply();
            return Result.success();
        } catch (IOException e) {
            return Result.retry();
        } catch (Exception e) {
            return Result.success();
        }
    }

    private static int post(String endpoint, String key, String token, JSONArray rows) throws IOException {
        if (rows == null || rows.length() == 0) return 200;
        HttpURLConnection c = (HttpURLConnection) new URL(endpoint).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setDoOutput(true);
        c.setRequestProperty("apikey", key);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Prefer", "resolution=merge-duplicates,return=minimal");
        byte[] body = rows.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = c.getOutputStream()) {
            os.write(body);
        }
        int code = c.getResponseCode();
        c.disconnect();
        return code;
    }

    private static String refreshToken(String base, String key, SharedPreferences sp) {
        String refresh = sp.getString("refresh", "");
        if (refresh.isEmpty()) return null;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(base + "/auth/v1/token?grant_type=refresh_token").openConnection();
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestProperty("apikey", key);
            c.setRequestProperty("Content-Type", "application/json");
            String body = "{\"refresh_token\":\"" + refresh + "\"}";
            try (OutputStream os = c.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
            if (c.getResponseCode() != 200) return null;
            String text = read(c.getInputStream());
            c.disconnect();
            JSONObject o = new JSONObject(text);
            String token = o.optString("access_token", "");
            String newRefresh = o.optString("refresh_token", refresh);
            if (token.isEmpty()) return null;
            sp.edit().putString("token", token).putString("refresh", newRefresh).apply();
            return token;
        } catch (Exception e) {
            return null;
        }
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int n;
        while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
        return out.toString("UTF-8");
    }
}
