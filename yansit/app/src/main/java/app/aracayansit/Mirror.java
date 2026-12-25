package app.aracayansit;

import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.projection.MediaProjection;
import android.os.Handler;
import android.os.Looper;
import android.view.Surface;
import java.util.LinkedHashSet;
import java.util.Set;

/** Telefondaki görüntü kaynağını araçtaki yüzeyle buluşturur. Yalnızca ana iş parçacığında kullanılır. */
final class Mirror {
    private static MediaProjection projection;
    private static VirtualDisplay display;
    private static Surface surface;
    private static final Set<Runnable> listeners = new LinkedHashSet<>();
    static int carW = 1280, carH = 720, carDpi = 160;

    private Mirror() {}

    static boolean running() { return projection != null; }
    static boolean onCar() { return surface != null; }
    static void listen(Runnable r) { listeners.add(r); }
    static void unlisten(Runnable r) { listeners.remove(r); }
    private static void changed() { for (Runnable r : listeners.toArray(new Runnable[0])) r.run(); }

    static void start(MediaProjection p, Runnable ended) {
        stop();
        projection = p;
        p.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { if (projection == p) { stop(); ended.run(); } }
        }, new Handler(Looper.getMainLooper()));
        // Android 14+ bir izinle tek sanal ekrana izin verir; bu yüzden ekran bir kez kurulur, yüzeyi sonradan değişir.
        display = p.createVirtualDisplay("AracaYansit", carW, carH, carDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, surface, null, null);
        changed();
    }

    static void stop() {
        MediaProjection p = projection;
        projection = null;
        if (display != null) { display.release(); display = null; }
        if (p != null) { p.stop(); changed(); }
    }

    static void attach(Surface s, int w, int h, int dpi) {
        surface = s;
        carW = w; carH = h; carDpi = Math.max(1, dpi);
        if (display != null) { display.resize(carW, carH, carDpi); display.setSurface(s); }
        changed();
    }

    static void detach() {
        surface = null;
        if (display != null) display.setSurface(null);
        changed();
    }
}
