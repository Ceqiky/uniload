package kz.bttu.uniload;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {

    private FrameLayout rootContainer;
    private WebView webView;
    private LinearLayout splashOverlay;
    private TextView splashStatus;

    private final ExecutorService bgExecutor = Executors.newCachedThreadPool();
    private volatile int serverPort = -1;
    private volatile int safeAreaTopDp = 0;
    private volatile int safeAreaBottomDp = 0;
    private volatile boolean pageReady = false;
    private long lastBackPressMs = 0L;

    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        setContentView(R.layout.activity_main);

        rootContainer = findViewById(R.id.rootContainer);
        webView = findViewById(R.id.webView);
        splashOverlay = findViewById(R.id.splashOverlay);
        splashStatus = findViewById(R.id.splashStatus);

        applySystemBarAppearance(isSystemDarkMode());
        setupInsets();
        setupFileChooser();
        setupWebView();
        setupBackHandler();
        bootEmbeddedServer();
    }

    private void setupInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer, (v, windowInsets) -> {
            Insets sysBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;

            safeAreaTopDp = Math.round(sysBars.top / density);
            safeAreaBottomDp = Math.round(sysBars.bottom / density);

            // Push WebView above the soft keyboard when IME is visible
            int bottomPad = Math.max(0, ime.bottom);
            v.setPadding(0, 0, 0, bottomPad);

            if (pageReady) {
                webView.evaluateJavascript(
                        "window.__onAndroidSafeAreaChanged && window.__onAndroidSafeAreaChanged();",
                        null
                );
            }
            return windowInsets;
        });
    }

    private void setupFileChooser() {
        fileChooserLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (filePathCallback == null) return;
                    Uri[] uris = null;
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        Intent data = result.getData();
                        if (data.getClipData() != null) {
                            int count = data.getClipData().getItemCount();
                            uris = new Uri[count];
                            for (int i = 0; i < count; i++) {
                                uris[i] = data.getClipData().getItemAt(i).getUri();
                            }
                        } else if (data.getData() != null) {
                            uris = new Uri[]{data.getData()};
                        }
                    }
                    filePathCallback.onReceiveValue(uris);
                    filePathCallback = null;
                }
        );
    }

    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setTextZoom(100);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.addJavascriptInterface(new AndroidBridge(), "UniLoadAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                if ("127.0.0.1".equals(host) || "localhost".equals(host)) {
                    return false;
                }
                openExternalUri(uri);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                view.evaluateJavascript(
                        "window.__onAndroidSafeAreaChanged && window.__onAndroidSafeAreaChanged();"
                                + "window.__onAndroidThemeChanged && window.__onAndroidThemeChanged();",
                        null
                );
                if (splashOverlay.getVisibility() == View.VISIBLE) {
                    webView.setVisibility(View.VISIBLE);
                    splashOverlay.animate()
                            .alpha(0f)
                            .setDuration(220)
                            .withEndAction(() -> splashOverlay.setVisibility(View.GONE))
                            .start();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "text/csv",
                            "text/comma-separated-values",
                            "application/csv",
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                            "application/vnd.ms-excel",
                            "text/plain"
                    });
                    fileChooserLauncher.launch(intent);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Не удалось открыть выбор файла", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });
    }

    private void setupBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (!pageReady) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                        "(function(){ return window.__tmaHandleBack ? !!window.__tmaHandleBack() : false; })()",
                        val -> {
                            if ("true".equals(val)) {
                                return;
                            }
                            long now = System.currentTimeMillis();
                            if (now - lastBackPressMs < 2000L) {
                                finish();
                            } else {
                                lastBackPressMs = now;
                                Toast.makeText(MainActivity.this, R.string.press_back_again, Toast.LENGTH_SHORT).show();
                            }
                        }
                );
            }
        });
    }

    private void bootEmbeddedServer() {
        bgExecutor.execute(() -> {
            try {
                if (!Python.isStarted()) {
                    Python.start(new AndroidPlatform(getApplicationContext()));
                }
                Python py = Python.getInstance();
                PyObject serverMod = py.getModule("android_server");
                String dbPath = new File(getFilesDir(), "workload.db").getAbsolutePath();
                int port = serverMod.callAttr("start_server", dbPath).toInt();
                serverPort = port;

                runOnUiThread(() -> {
                    if (!isFinishing() && !isDestroyed()) {
                        webView.loadUrl("http://127.0.0.1:" + port + "/mobile");
                    }
                });
            } catch (Throwable t) {
                t.printStackTrace();
                runOnUiThread(() -> {
                    if (splashStatus != null) {
                        splashStatus.setText("Ошибка запуска: " + t.getMessage());
                    }
                });
            }
        });
    }

    private boolean isSystemDarkMode() {
        int nightFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightFlags == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applySystemBarAppearance(boolean dark) {
        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (ctrl != null) {
            ctrl.setAppearanceLightStatusBars(!dark);
            ctrl.setAppearanceLightNavigationBars(!dark);
        }
        int bg = dark ? Color.BLACK : Color.parseColor("#F2F2F7");
        getWindow().getDecorView().setBackgroundColor(bg);
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean dark = isSystemDarkMode();
        applySystemBarAppearance(dark);
        if (pageReady) {
            webView.evaluateJavascript(
                    "window.__onAndroidThemeChanged && window.__onAndroidThemeChanged();",
                    null
            );
        }
    }

    private void openExternalUri(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Не найдено приложение для открытия ссылки", Toast.LENGTH_SHORT).show();
        }
    }

    private String sanitizeFilename(String name, String fallback) {
        String clean = (name == null || name.trim().isEmpty()) ? fallback : name.trim();
        clean = clean.replaceAll("[^a-zA-Z0-9._\\-\\u0400-\\u04FF]", "_");
        return clean.isEmpty() ? fallback : clean;
    }

    private String guessMimeType(String filename) {
        String lower = filename.toLowerCase();
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".csv")) return "text/csv";
        if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String ext = MimeTypeMap.getFileExtensionFromUrl(filename);
        if (ext != null && !ext.isEmpty()) {
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }

    private byte[] fetchBytes(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        String cookies = CookieManager.getInstance().getCookie(urlStr);
        if (cookies != null && !cookies.isEmpty()) {
            conn.setRequestProperty("Cookie", cookies);
        }
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new RuntimeException("HTTP " + code);
        }
        try (InputStream in = conn.getInputStream();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            conn.disconnect();
        }
    }

    private File writeSharedCacheFile(String filename, byte[] data) throws Exception {
        File dir = new File(getCacheDir(), "shared");
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, filename);
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write(data);
        }
        return f;
    }

    private void saveToDownloads(String filename, String mimeType, byte[] data) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            cv.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/UniLoad");
            ContentResolver cr = getContentResolver();
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri != null) {
                try (OutputStream os = cr.openOutputStream(uri)) {
                    if (os != null) os.write(data);
                }
            }
        } else {
            File dlDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dlDir != null) {
                if (!dlDir.exists()) dlDir.mkdirs();
                File out = new File(dlDir, filename);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(data);
                }
            }
        }
    }

    private class AndroidBridge {

        @JavascriptInterface
        public boolean isDarkTheme() {
            return isSystemDarkMode();
        }

        @JavascriptInterface
        public void setDarkTheme(boolean dark) {
            runOnUiThread(() -> applySystemBarAppearance(dark));
        }

        @JavascriptInterface
        public int getSafeAreaTop() {
            return safeAreaTopDp;
        }

        @JavascriptInterface
        public int getSafeAreaBottom() {
            return safeAreaBottomDp;
        }

        @JavascriptInterface
        public void haptic(String style) {
            runOnUiThread(() -> {
                try {
                    if ("selection".equals(style) || "light".equals(style)) {
                        webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                    } else if ("medium".equals(style) || "heavy".equals(style) || "success".equals(style)) {
                        webView.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK);
                    } else {
                        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                        if (v != null && v.hasVibrator()) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                v.vibrate(VibrationEffect.createOneShot(20, VibrationEffect.DEFAULT_AMPLITUDE));
                            } else {
                                v.vibrate(20);
                            }
                        }
                    }
                } catch (Throwable ignored) {
                }
            });
        }

        @JavascriptInterface
        public void shareFile(String url, String filename) {
            final String safeName = sanitizeFilename(filename, "uniload_report.pdf");
            final String mime = guessMimeType(safeName);
            bgExecutor.execute(() -> {
                try {
                    byte[] data = fetchBytes(url);
                    File file = writeSharedCacheFile(safeName, data);
                    Uri contentUri = FileProvider.getUriForFile(
                            MainActivity.this,
                            getPackageName() + ".fileprovider",
                            file
                    );
                    runOnUiThread(() -> {
                        Intent share = new Intent(Intent.ACTION_SEND);
                        share.setType(mime);
                        share.putExtra(Intent.EXTRA_STREAM, contentUri);
                        share.putExtra(Intent.EXTRA_SUBJECT, safeName);
                        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(share, safeName));
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> Toast.makeText(
                            MainActivity.this,
                            "Не удалось подготовить файл: " + e.getMessage(),
                            Toast.LENGTH_SHORT
                    ).show());
                }
            });
        }

        @JavascriptInterface
        public void downloadFile(String url, String filename) {
            final String safeName = sanitizeFilename(filename, "uniload_export.csv");
            final String mime = guessMimeType(safeName);
            bgExecutor.execute(() -> {
                try {
                    byte[] data = fetchBytes(url);
                    try {
                        saveToDownloads(safeName, mime, data);
                    } catch (Throwable ignored) {
                    }
                    File file = writeSharedCacheFile(safeName, data);
                    Uri contentUri = FileProvider.getUriForFile(
                            MainActivity.this,
                            getPackageName() + ".fileprovider",
                            file
                    );
                    runOnUiThread(() -> {
                        Toast.makeText(
                                MainActivity.this,
                                "Сохранено в Загрузки: " + safeName,
                                Toast.LENGTH_LONG
                        ).show();
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                        viewIntent.setDataAndType(contentUri, mime);
                        viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        try {
                            startActivity(Intent.createChooser(viewIntent, safeName));
                        } catch (ActivityNotFoundException ignored) {
                        }
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> Toast.makeText(
                            MainActivity.this,
                            "Ошибка скачивания: " + e.getMessage(),
                            Toast.LENGTH_SHORT
                    ).show());
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            runOnUiThread(() -> {
                if (url != null && !url.isEmpty()) {
                    openExternalUri(Uri.parse(url));
                }
            });
        }
    }

    @Override
    protected void onDestroy() {
        bgExecutor.shutdownNow();
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
