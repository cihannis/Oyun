package app.aracayansit;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;

/** Yansıtma sürerken çalışan ön plan hizmeti. */
public class MirrorService extends Service {
    static final String STOP = "stop", CODE = "code", DATA = "data";
    private static MirrorService live;
    private PowerManager.WakeLock awake;
    private View holder;

    @Override public IBinder onBind(Intent i) { return null; }

    @SuppressWarnings("deprecation")
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i == null || STOP.equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        live = this;
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, MirrorService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, channel(this, "run", "Yansıtma", NotificationManager.IMPORTANCE_LOW))
                .setSmallIcon(R.drawable.ic_mirror).setContentTitle("Ekran araca yansıtılıyor").setContentIntent(open).setOngoing(true)
                .addAction(new Notification.Action.Builder(null, "Durdur", stop).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            else startForeground(1, n);
            Intent data = i.getParcelableExtra(DATA);
            MediaProjection p = data == null ? null : getSystemService(MediaProjectionManager.class).getMediaProjection(i.getIntExtra(CODE, 0), data);
            if (p == null) { stopSelf(); return START_NOT_STICKY; }
            Mirror.start(p, this::stopSelf);
        } catch (SecurityException | IllegalStateException e) { // izin geri alınmış
            stopSelf();
            return START_NOT_STICKY;
        }
        if (awake == null) {
            // Ekran kapanırsa yansıtma da durur; bu kilit ekranı kısık parlaklıkta açık tutar.
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.SCREEN_DIM_WAKE_LOCK, "aracayansit:ekran");
            awake.acquire();
        }
        applyWide();
        return START_NOT_STICKY;
    }

    static boolean wide(Context c) { return c.getSharedPreferences("a", MODE_PRIVATE).getBoolean("wide", false) && Settings.canDrawOverlays(c); }
    static void refreshWide() { if (live != null) live.applyWide(); }

    /** Görünmez, dokunulmaz bir pencere telefonu yatay konumda tutar. */
    private void applyWide() {
        WindowManager wm = getSystemService(WindowManager.class);
        boolean want = wide(this) && Mirror.running();
        if (want && holder == null) {
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, PixelFormat.TRANSLUCENT);
            p.screenOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
            holder = new View(this);
            try { wm.addView(holder, p); } catch (RuntimeException e) { holder = null; }
        } else if (!want && holder != null) { wm.removeView(holder); holder = null; }
    }

    @Override public void onDestroy() {
        live = null;
        Mirror.stop();
        applyWide();
        if (awake != null && awake.isHeld()) awake.release();
        super.onDestroy();
    }

    static String channel(Context c, String id, String name, int importance) {
        c.getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(id, name, importance));
        return id;
    }
}
