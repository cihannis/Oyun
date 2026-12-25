package app.aracayansit;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Rect;
import androidx.annotation.NonNull;
import androidx.car.app.AppManager;
import androidx.car.app.CarContext;
import androidx.car.app.CarToast;
import androidx.car.app.HostException;
import androidx.car.app.Screen;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;
import androidx.car.app.model.Action;
import androidx.car.app.model.ActionStrip;
import androidx.car.app.model.CarIcon;
import androidx.car.app.model.MessageTemplate;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.core.graphics.drawable.IconCompat;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

final class MirrorScreen extends Screen {
    private final Runnable refresh = this::renew;

    private final SurfaceCallback surface = new SurfaceCallback() {
        @Override public void onSurfaceAvailable(@NonNull SurfaceContainer c) {
            if (c.getSurface() != null && c.getWidth() > 0 && c.getHeight() > 0) Mirror.attach(c.getSurface(), c.getWidth(), c.getHeight(), c.getDpi());
        }
        @Override public void onSurfaceDestroyed(@NonNull SurfaceContainer c) { Mirror.detach(); }
        @Override public void onVisibleAreaChanged(@NonNull Rect r) {}
        @Override public void onClick(float x, float y) { TouchService.tap(x, y); }
        @Override public void onScroll(float dx, float dy) { TouchService.scroll(dx, dy); }
    };

    MirrorScreen(CarContext c) {
        super(c);
        getLifecycle().addObserver(new DefaultLifecycleObserver() {
            @Override public void onCreate(@NonNull LifecycleOwner o) {
                c.getCarService(AppManager.class).setSurfaceCallback(surface);
                Mirror.listen(refresh);
            }
            @Override public void onDestroy(@NonNull LifecycleOwner o) { Mirror.unlisten(refresh); Mirror.detach(); }
        });
    }

    /** Araç bağlantısı o anda kopmuşsa yenileme hata verir; yansıtmayı çökertmesin. */
    private void renew() {
        try { invalidate(); } catch (HostException e) { android.util.Log.w("AracaYansit", "araç bağlantısı yok", e); }
    }

    @NonNull @Override public Template onGetTemplate() {
        if (!Mirror.running()) {
            return new MessageTemplate.Builder("Telefonunda Araca Yansıt'ı aç ve Yansıtmayı başlat'a dokun.")
                    .setTitle("Araca Yansıt").setHeaderAction(Action.APP_ICON)
                    .addAction(new Action.Builder().setTitle("Telefona bildirim gönder").setOnClickListener(this::remind).build())
                    .build();
        }
        ActionStrip.Builder top = new ActionStrip.Builder();
        if (TouchService.on()) top.addAction(icon(R.drawable.ic_back, TouchService::back)).addAction(icon(R.drawable.ic_home, TouchService::home));
        top.addAction(icon(R.drawable.ic_stop, () -> getCarContext().stopService(new Intent(getCarContext(), MirrorService.class))));
        NavigationTemplate.Builder t = new NavigationTemplate.Builder().setActionStrip(top.build());
        // Pan düğmesi olmadan Android Auto dokunuşları uygulamaya iletmez.
        if (TouchService.on() && getCarContext().getCarAppApiLevel() >= 2) t.setMapActionStrip(new ActionStrip.Builder().addAction(Action.PAN).build());
        return t.build();
    }

    private Action icon(int id, Runnable r) {
        return new Action.Builder().setIcon(new CarIcon.Builder(IconCompat.createWithResource(getCarContext(), id)).build()).setOnClickListener(r::run).build();
    }

    private void remind() {
        CarContext c = getCarContext();
        PendingIntent open = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        String ch = MirrorService.channel(c, "ask", "Başlatma isteği", NotificationManager.IMPORTANCE_HIGH);
        nm.notify(2, new Notification.Builder(c, ch).setSmallIcon(R.drawable.ic_mirror).setContentTitle("Yansıtmayı başlat").setContentText("Açmak için dokun").setContentIntent(open).setAutoCancel(true).build());
        CarToast.makeText(c, nm.areNotificationsEnabled() ? "Telefonuna bildirim gönderildi" : "Telefonda bildirim izni kapalı", CarToast.LENGTH_LONG).show();
    }
}
