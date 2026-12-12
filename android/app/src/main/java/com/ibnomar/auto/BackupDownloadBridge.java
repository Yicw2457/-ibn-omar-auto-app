package com.ibnomar.auto;

import android.app.Activity;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class BackupDownloadBridge {
    private final Activity activity;
    private final WebView webView;

    BackupDownloadBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @JavascriptInterface
    public boolean saveBackup(String filename, String contents) {
        Uri currentPage = Uri.parse(webView.getUrl() == null ? "" : webView.getUrl());
        if (!"inomgdyy5qery.kimi.place".equals(currentPage.getHost())) {
            return false;
        }

        String safeName = filename == null ? "" : filename.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (!safeName.matches("[\\p{L}\\p{N}._-]+\\.json") || contents == null) {
            return false;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                saveToDownloads(safeName, contents);
            } else {
                saveToAppDownloads(safeName, contents);
            }
            activity.runOnUiThread(() ->
                    Toast.makeText(activity, "تم حفظ النسخة في مجلد التنزيلات", Toast.LENGTH_LONG).show()
            );
            return true;
        } catch (Exception error) {
            activity.runOnUiThread(() ->
                    Toast.makeText(activity, "تعذر حفظ النسخة الاحتياطية", Toast.LENGTH_LONG).show()
            );
            return false;
        }
    }

    private void saveToDownloads(String filename, String contents) throws Exception {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
        values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        values.put(MediaStore.Downloads.IS_PENDING, 1);

        Uri fileUri = activity.getContentResolver().insert(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI, values
        );
        if (fileUri == null) {
            throw new IllegalStateException("Could not create backup file");
        }

        try {
            try (OutputStream output = activity.getContentResolver().openOutputStream(fileUri)) {
                if (output == null) {
                    throw new IllegalStateException("Could not open backup file");
                }
                output.write(contents.getBytes(StandardCharsets.UTF_8));
            }
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.Downloads.IS_PENDING, 0);
            activity.getContentResolver().update(fileUri, ready, null, null);
        } catch (Exception error) {
            activity.getContentResolver().delete(fileUri, null, null);
            throw error;
        }
    }

    private void saveToAppDownloads(String filename, String contents) throws Exception {
        File directory = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (directory == null || (!directory.exists() && !directory.mkdirs())) {
            throw new IllegalStateException("Could not access downloads directory");
        }
        File file = new File(directory, filename);
        try (FileOutputStream output = new FileOutputStream(file)) {
            output.write(contents.getBytes(StandardCharsets.UTF_8));
        }
    }
}
