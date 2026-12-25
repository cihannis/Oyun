package app.aracayansit;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Path;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.os.Handler;
import android.os.Looper;
import android.view.Display;
import android.view.accessibility.AccessibilityEvent;

/** Araçtaki dokunuşları telefonda uygular. Ekran içeriğini okumaz. */
public class TouchService extends AccessibilityService {
    private static TouchService live;
    private static float sumX, sumY;
    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static final Runnable flush = TouchService::sendSwipe;

    static boolean on() { return live != null; }
    @Override protected void onServiceConnected() { live = this; }
    @Override public boolean onUnbind(Intent i) { live = null; return super.onUnbind(i); }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) {}
    @Override public void onInterrupt() {}

    static void back() { if (live != null) live.performGlobalAction(GLOBAL_ACTION_BACK); }
    static void home() { if (live != null) live.performGlobalAction(GLOBAL_ACTION_HOME); }

    @SuppressWarnings("deprecation")
    private Fit fit() {
        Point p = new Point();
        getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY).getRealSize(p);
        return new Fit(Mirror.carW, Mirror.carH, p.x, p.y);
    }

    static void tap(float x, float y) {
        if (live == null || !Mirror.running()) return;
        float[] p = live.fit().toPhone(x, y);
        if (p != null) live.draw(p[0], p[1], p[0], p[1], 60);
    }

    /** Araç kaydırmayı parça parça bildirir; parmak durunca tek hareket olarak gönderilir. */
    static void scroll(float dx, float dy) {
        if (live == null || !Mirror.running()) return;
        sumX += dx; sumY += dy;
        handler.removeCallbacks(flush);
        handler.postDelayed(flush, 90);
    }

    private static void sendSwipe() {
        float x = sumX, y = sumY;
        sumX = sumY = 0;
        if (live == null || Math.hypot(x, y) < 8) return;
        float[] s = live.fit().swipe(x, y);
        live.draw(s[0], s[1], s[2], s[3], 220);
    }

    private void draw(float x0, float y0, float x1, float y1, long ms) {
        Path path = new Path();
        path.moveTo(x0, y0);
        if (x0 != x1 || y0 != y1) path.lineTo(x1, y1);
        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(path, 0, ms)).build(), null, null);
    }
}
