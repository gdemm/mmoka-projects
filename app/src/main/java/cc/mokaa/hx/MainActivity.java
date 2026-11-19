package cc.mokaa.hx;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
  private WebView web;
  private String ver; // ETag of game.js when the page was loaded
  private static final String VER_URL = "https://hx7k2.mokaa.ccwu.cc/game.js";

  // Fetch game.js ETag off the UI thread; reload the page if the live version changed since load.
  private void checkUpdate(final boolean init) {
    new Thread(() -> {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(VER_URL).openConnection();
        c.setRequestMethod("HEAD"); c.setUseCaches(false); c.setConnectTimeout(5000); c.setReadTimeout(5000);
        String e = c.getHeaderField("ETag"); c.disconnect();
        if (e == null) return;
        if (init || ver == null) { ver = e; return; }
        if (!e.equals(ver)) { ver = e; runOnUiThread(() -> { web.clearCache(false); web.loadUrl("https://hx7k2.mokaa.ccwu.cc/"); }); }
      } catch (Exception ignored) {}
    }).start();
  }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    Window w = getWindow();
    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
    if (Build.VERSION.SDK_INT >= 28) w.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    requestMaxRefresh(w);
    web = new WebView(this);
    web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);
    web.setWebViewClient(new WebViewClient());
    web.setWebChromeClient(new WebChromeClient()); // needed for confirm()/alert() dialogs (exit button)
    setContentView(web);
    hideBars();
    web.loadUrl("https://hx7k2.mokaa.ccwu.cc/");
    checkUpdate(true);
  }

  private void requestMaxRefresh(Window w) {
    if (Build.VERSION.SDK_INT < 23) return;
    Display d = getWindowManager().getDefaultDisplay();
    Display.Mode cur = d.getMode(), best = cur;
    for (Display.Mode m : d.getSupportedModes()) {
      if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight() && m.getRefreshRate() > best.getRefreshRate()) best = m;
    }
    WindowManager.LayoutParams p = w.getAttributes();
    p.preferredDisplayModeId = best.getModeId();
    p.preferredRefreshRate = best.getRefreshRate();
    w.setAttributes(p);
  }

  private void hideBars() {
    web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
  }

  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) { hideBars(); requestMaxRefresh(getWindow()); } }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); checkUpdate(false); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
