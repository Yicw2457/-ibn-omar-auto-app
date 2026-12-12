package com.ibnomar.auto;

import android.app.Activity;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {
    private static final String APP_HOST = "inomgdyy5qery.kimi.place";
    private static final String APP_URL = "https://" + APP_HOST + "/login";
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        webView.addJavascriptInterface(new BackupDownloadBridge(this, webView), "IbnOmarAndroid");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!APP_HOST.equals(uri.getHost())
                        || !"GET".equals(request.getMethod())
                        || uri.getPath() == null
                        || uri.getPath().startsWith("/api/")) {
                    return super.shouldInterceptRequest(view, request);
                }

                if (request.isForMainFrame()) {
                    return openBundledAsset("www/index.html", "text/html");
                }

                String path = uri.getPath();
                if (path.contains("..")) {
                    return super.shouldInterceptRequest(view, request);
                }
                return openBundledAsset("www" + path, mimeType(path));
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            loadBundledApp();
        }
    }

    private void loadBundledApp() {
        try (InputStream input = getAssets().open("www/index.html")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
            }
            webView.loadDataWithBaseURL(
                    APP_URL,
                    output.toString("UTF-8"),
                    "text/html",
                    "UTF-8",
                    APP_URL
            );
        } catch (IOException error) {
            Log.e("IbnOmar", "Could not load bundled app assets", error);
            webView.loadUrl(APP_URL);
        }
    }

    private WebResourceResponse openBundledAsset(String path, String contentType) {
        try {
            AssetManager assets = getAssets();
            String encoding = contentType.startsWith("text/")
                    || contentType.contains("javascript")
                    || contentType.contains("json") ? "UTF-8" : null;
            return new WebResourceResponse(contentType, encoding, assets.open(path));
        } catch (FileNotFoundException error) {
            return null;
        } catch (IOException error) {
            Log.e("IbnOmar", "Could not read bundled asset: " + path, error);
            return null;
        }
    }

    private String mimeType(String path) {
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".html")) return "text/html";
        return "application/octet-stream";
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
