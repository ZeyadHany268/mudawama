package com.zeyadhany.mudawama;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        registerPlugin(SyncBridge.class);
        super.onCreate(savedInstanceState);
        openToday(getIntent());
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openToday(intent);
    }

    /** الضغط على الودجت بيفتح التطبيق على قائمة النهاردة مهما كان آخر تاب مفتوح. */
    private void openToday(Intent intent) {
        if (intent == null || !"today".equals(intent.getStringExtra("route"))) return;
        if (getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript("window.location.hash = '#/';", null));
    }
}
