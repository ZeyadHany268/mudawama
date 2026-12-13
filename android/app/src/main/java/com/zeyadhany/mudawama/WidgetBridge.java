package com.zeyadhany.mudawama;

import android.content.Context;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** الجسر بين الويب والودجت: بيستقبل ملخص اليوم ويكتبه في SharedPreferences. */
@CapacitorPlugin(name = "MudawamaWidget")
public class WidgetBridge extends Plugin {
    public static final String PREFS = "mudawama_widget";

    @PluginMethod
    public void setData(PluginCall call) {
        String json = call.getString("json", "{}");
        Context ctx = getContext();
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("data", json).apply();
        MudawamaWidget.refreshAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void refresh(PluginCall call) {
        MudawamaWidget.refreshAll(getContext());
        call.resolve();
    }
}
