package com.pingpong.manager;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity {

    private static final int MAX_IMPORT_BYTES = 20 * 1024 * 1024;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingImportText;
    private String pendingImportError;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int n = data.getClipData().getItemCount();
                        results = new Uri[n];
                        for (int i = 0; i < n; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            });

    private final ActivityResultLauncher<Intent> tournamentPickerLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getResultCode() != RESULT_OK || result.getData() == null) return;
                Intent data = result.getData();
                Uri uri = data.getData();
                if (uri == null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    uri = data.getClipData().getItemAt(0).getUri();
                }
                if (uri != null) {
                    importTournamentFromUri(uri);
                }
            });

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0B0B0F);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                if (isMediaOnlyAccept(params)) {
                    try {
                        fileChooserLauncher.launch(params.createIntent());
                        return true;
                    } catch (Exception ignored) {
                    }
                }
                if (launchAllFilesPicker(fileChooserLauncher)) {
                    return true;
                }
                filePathCallback = null;
                return false;
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                        "window.handleAndroidBack ? window.handleAndroidBack() : false",
                        value -> {
                            if (!"true".equals(value)) {
                                finish();
                            }
                        }
                );
            }
        });

        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 101);
        }

        handleIncomingIntent(getIntent());
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private static boolean isMediaOnlyAccept(WebChromeClient.FileChooserParams params) {
        if (params == null) return false;
        String[] acceptTypes = params.getAcceptTypes();
        if (acceptTypes == null || acceptTypes.length == 0) return false;
        boolean sawMedia = false;
        for (String entry : acceptTypes) {
            if (entry == null) continue;
            for (String token : entry.split(",")) {
                String t = token.trim().toLowerCase();
                if (t.isEmpty()) continue;
                if (t.startsWith("image/") || t.startsWith("video/") || t.startsWith("audio/")) {
                    sawMedia = true;
                } else {
                    return false;
                }
            }
        }
        return sawMedia;
    }

    private boolean launchAllFilesPicker(ActivityResultLauncher<Intent> launcher) {
        Intent openDoc = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        openDoc.addCategory(Intent.CATEGORY_OPENABLE);
        openDoc.setType("*/*");
        try {
            launcher.launch(openDoc);
            return true;
        } catch (Exception ignored) {
        }
        Intent getContent = new Intent(Intent.ACTION_GET_CONTENT);
        getContent.addCategory(Intent.CATEGORY_OPENABLE);
        getContent.setType("*/*");
        try {
            launcher.launch(Intent.createChooser(getContent, "Seleccionar archivo .pingpong"));
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null) return;
        intent.setData(null);
        importTournamentFromUri(uri);
    }

    private void importTournamentFromUri(Uri uri) {
        new Thread(() -> {
            String text = null;
            String error = null;
            try {
                text = readUtf8Text(uri);
            } catch (Exception e) {
                error = e.getMessage() != null ? e.getMessage() : "No se pudo leer el archivo.";
            }
            synchronized (MainActivity.this) {
                if (error != null) {
                    pendingImportText = null;
                    pendingImportError = error;
                } else {
                    pendingImportError = null;
                    pendingImportText = text;
                }
            }
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript("window.onAndroidPendingImport && window.onAndroidPendingImport()", null);
                }
            });
        }).start();
    }

    private String readUtf8Text(Uri uri) throws IOException {
        ContentResolver resolver = getContentResolver();
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) {
                throw new IOException("No se pudo abrir el archivo seleccionado.");
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int total = 0;
            int read;
            while ((read = is.read(buf)) != -1) {
                total += read;
                if (total > MAX_IMPORT_BYTES) {
                    throw new IOException("El archivo es demasiado grande.");
                }
                out.write(buf, 0, read);
            }
            String text = new String(out.toByteArray(), StandardCharsets.UTF_8);
            if (text.startsWith("\uFEFF")) {
                text = text.substring(1);
            }
            return text;
        }
    }

    private static String sanitizeName(String name) {
        String clean = name == null ? "archivo" : name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return clean.isEmpty() ? "archivo" : clean;
    }

    public class AndroidBridge {

        @JavascriptInterface
        public void pickTournamentFile() {
            runOnUiThread(() -> {
                if (!launchAllFilesPicker(tournamentPickerLauncher)) {
                    synchronized (MainActivity.this) {
                        pendingImportText = null;
                        pendingImportError = "No se encontró un selector de archivos en el dispositivo.";
                    }
                    if (webView != null) {
                        webView.evaluateJavascript("window.onAndroidPendingImport && window.onAndroidPendingImport()", null);
                    }
                }
            });
        }

        @JavascriptInterface
        public String consumePendingImport() {
            synchronized (MainActivity.this) {
                String res = pendingImportText;
                pendingImportText = null;
                return res;
            }
        }

        @JavascriptInterface
        public String consumePendingImportError() {
            synchronized (MainActivity.this) {
                String res = pendingImportError;
                pendingImportError = null;
                return res;
            }
        }

        @JavascriptInterface
        public String saveTextFile(String filename, String content, String mimeType) {
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            String safeName = sanitizeName(filename);
            String effectiveMime = safeName.toLowerCase().endsWith(".pingpong")
                    ? "application/octet-stream"
                    : (mimeType != null ? mimeType : "application/octet-stream");
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, effectiveMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/PingPongManager");
                    ContentResolver resolver = getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IOException("No se pudo crear el archivo en Descargas.");
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) throw new IOException("No se pudo abrir el archivo.");
                        os.write(bytes);
                    }
                    return "Guardado en Descargas/PingPongManager/" + safeName;
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "PingPongManager");
                    if (!dir.exists()) dir.mkdirs();
                    File out = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        fos.write(bytes);
                    }
                    return "Guardado en Descargas/PingPongManager/" + safeName;
                }
            } catch (Exception e) {
                throw new RuntimeException(e.getMessage());
            }
        }

        @JavascriptInterface
        public String saveBase64Image(String filename, String base64Data) {
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            String safeName = sanitizeName(filename);
            if (!safeName.toLowerCase().endsWith(".png")) safeName += ".png";
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/PingPongManager");
                    ContentResolver resolver = getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IOException("No se pudo crear la imagen en Galería.");
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) throw new IOException("No se pudo abrir la imagen.");
                        os.write(bytes);
                    }
                    return "Imagen guardada en Pictures/PingPongManager/" + safeName;
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "PingPongManager");
                    if (!dir.exists()) dir.mkdirs();
                    File out = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        fos.write(bytes);
                    }
                    Intent scan = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(out));
                    sendBroadcast(scan);
                    return "Imagen guardada en Pictures/PingPongManager/" + safeName;
                }
            } catch (Exception e) {
                throw new RuntimeException(e.getMessage());
            }
        }

        @JavascriptInterface
        public void shareBase64File(String filename, String base64Data, String mimeType) {
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            shareBytes(filename, bytes, mimeType);
        }

        @JavascriptInterface
        public void shareTextFile(String filename, String content, String mimeType) {
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            shareBytes(filename, bytes, mimeType);
        }

        private void shareBytes(String filename, byte[] bytes, String mimeType) {
            String safeName = sanitizeName(filename);
            try {
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, safeName);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(bytes);
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", out);
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType(mimeType != null ? mimeType : "*/*");
                share.putExtra(Intent.EXTRA_STREAM, uri);
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(share, "Compartir " + safeName)));
            } catch (Exception e) {
                throw new RuntimeException(e.getMessage());
            }
        }
    }
}
