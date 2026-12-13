package com.zeyadhany.mudawama;

import android.content.Context;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** بياخد من الويب: إعدادات الحساب ونسخة كاملة من البيانات، عشان الشغل في الخلفية يرفعها. */
@CapacitorPlugin(name = "MudawamaSync")
public class SyncBridge extends Plugin {
    public static final String PREFS = "mudawama_sync";

    @PluginMethod
    public void configure(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString("url", call.getString("url", ""))
                .putString("anonKey", call.getString("anonKey", ""))
                .putString("token", call.getString("accessToken", ""))
                .putString("refresh", call.getString("refreshToken", ""))
                .putString("userId", call.getString("userId", ""))
                .apply();
        SyncWorker.schedule(ctx);
        call.resolve();
    }

    @PluginMethod
    public void push(PluginCall call) {
        String json = call.getString("json", "{}");
        Context ctx = getContext();
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString("snapshot", json)
                .putBoolean("dirty", true)
                .apply();
        SyncWorker.flushNow(ctx);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        SyncWorker.cancel(ctx);
        call.resolve();
    }
}
