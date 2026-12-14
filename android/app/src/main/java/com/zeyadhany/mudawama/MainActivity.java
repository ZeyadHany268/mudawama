package com.zeyadhany.mudawama;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** مدة الضغطة التانية اللي بتخرج من التطبيق. */
    private static final long EXIT_WINDOW_MS = 2000L;
    private long lastBackAt = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        registerPlugin(SyncBridge.class);
        registerPlugin(NotifyBridge.class);
        super.onCreate(savedInstanceState);
        // القناة بتتعمل من أول تشغيل، مش لما أول تذكير يشتغل.
        NotifyBridge.ensureChannel(getApplicationContext());
        openToday(getIntent());

        // معالج الرجوع الحديث (OnBackPressedDispatcher) بدل onBackPressed المهجورة،
        // عشان يشتغل بنفس الشكل على أندرويد 13+ مع الـpredictive back.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBack();
            }
        });
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openToday(intent);
    }

    /** الضغط على الودجت بيفتح التطبيق على قائمة النهاردة مهما كان آخر تاب مفتوح. */
    private void openToday(Intent intent) {
        if (intent == null || !"today".equals(intent.getStringExtra("route"))) return;
        WebView web = webView();
        if (web == null) return;
        web.post(() -> web.evaluateJavascript("window.location.hash = '#/';", null));
    }

    private WebView webView() {
        if (getBridge() == null) return null;
        return getBridge().getWebView();
    }

    /**
     * ترتيب الرجوع: تاريخ الويب الأول، وبعدين رجوع لتاب النهاردة،
     * وبعدين ضغطة تانية خلال ثانيتين بتعمل background للتطبيق بدل ما تقفله.
     */
    private void handleBack() {
        WebView web = webView();
        if (web == null) {
            leave();
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        web.evaluateJavascript(
                "(typeof window.__mudawamaBack === 'function') && window.__mudawamaBack() ? '1' : '0'",
                value -> {
                    if ("\"1\"".equals(value)) return;
                    leave();
                });
    }

    private void leave() {
        long now = System.currentTimeMillis();
        if (now - lastBackAt <= EXIT_WINDOW_MS) {
            lastBackAt = 0L;
            moveTaskToBack(true);
            return;
        }
        lastBackAt = now;
        Toast.makeText(this, R.string.back_again_to_exit, Toast.LENGTH_SHORT).show();
    }
}
