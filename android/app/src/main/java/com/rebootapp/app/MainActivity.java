package com.rebootapp.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.rebootapp.app.NativeInfoPlugin;
import com.rebootapp.app.VpnPermissionPlugin;
import com.rebootapp.app.VpnControlPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeInfoPlugin.class);
        registerPlugin(VpnPermissionPlugin.class);
        registerPlugin(VpnControlPlugin.class);
        super.onCreate(savedInstanceState);
        // Tratar o Intent inicial (app aberto da notificação quando estava fechado)
        handleBlockedSiteIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Tratar o Intent quando o app já estava aberto (singleTask → onNewIntent)
        handleBlockedSiteIntent(intent);
    }

    private void handleBlockedSiteIntent(Intent intent) {
        if (intent == null) return;
        String site = intent.getStringExtra("blocked_site");
        if (site == null || site.isEmpty()) return;
        // Sanitizar: manter apenas caracteres válidos de domínio
        String safeSite = site.replaceAll("[^a-zA-Z0-9.\\-]", "");
        if (safeSite.isEmpty()) return;

        final String route = "/blocked?site=" + safeSite;
        if (getBridge() != null) {
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(
                    "window.location.href='" + route + "'", null
                )
            );
        }
    }
}
