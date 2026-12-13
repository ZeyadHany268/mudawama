package com.zeyadhany.mudawama;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        registerPlugin(SyncBridge.class);
        super.onCreate(savedInstanceState);
    }
}
