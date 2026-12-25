package app.aracayansit;

import static org.junit.Assert.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.robolectric.Shadows.shadowOf;
import android.app.NotificationManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.hardware.display.VirtualDisplay;
import android.graphics.SurfaceTexture;
import android.media.projection.MediaProjection;
import android.view.Surface;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import androidx.car.app.model.Action;
import androidx.car.app.model.MessageTemplate;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.car.app.testing.ScreenController;
import androidx.car.app.testing.TestCarContext;
import androidx.lifecycle.Lifecycle;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {30, 35})
public class CarTest {
    TestCarContext car;
    @Before public void up() { car = TestCarContext.createCarContext(RuntimeEnvironment.getApplication()); car.updateHandshakeInfo(new androidx.car.app.HandshakeInfo("test", 5)); }
    @After public void down() { Mirror.stop(); Mirror.detach(); }

    final VirtualDisplay vd = mock(VirtualDisplay.class);
    final MediaProjection mp = mock(MediaProjection.class);
    MediaProjection projection() {
        when(mp.createVirtualDisplay(any(), anyInt(), anyInt(), anyInt(), anyInt(), any(), any(), any())).thenReturn(vd);
        return mp;
    }

    @Test public void sadeSurumErisilebilirlikIstemez() throws Exception {
        android.content.pm.ServiceInfo[] all = car.getPackageManager().getPackageInfo(car.getPackageName(), android.content.pm.PackageManager.GET_SERVICES).services;
        boolean has = false;
        for (android.content.pm.ServiceInfo i : all) has |= android.Manifest.permission.BIND_ACCESSIBILITY_SERVICE.equals(i.permission);
        assertEquals(car.getResources().getBoolean(R.bool.touch), has);
    }
    @Test public void baslamadanYolGosterir() {
        MessageTemplate t = (MessageTemplate) new MirrorScreen(car).onGetTemplate();
        t.getActions().get(0).getOnClickDelegate().sendClick(new androidx.car.app.OnDoneCallback() {});
        shadowOf(android.os.Looper.getMainLooper()).idle();
        assertEquals(1, shadowOf(car.getSystemService(NotificationManager.class)).size());
    }
    @Test public void yansirkenAracSablonuGecerli() {
        ScreenController c = new ScreenController(new MirrorScreen(car));
        c.moveToState(Lifecycle.State.RESUMED);
        Mirror.start(projection(), () -> {});
        NavigationTemplate t = (NavigationTemplate) c.getScreen().onGetTemplate();
        assertEquals(1, t.getActionStrip().getActions().size());
        assertNull(t.getMapActionStrip());
        TouchService s = Robolectric.setupService(TouchService.class);
        s.onServiceConnected();
        t = (NavigationTemplate) c.getScreen().onGetTemplate();
        assertEquals(3, t.getActionStrip().getActions().size());
        assertEquals(Action.TYPE_PAN, t.getMapActionStrip().getActions().get(0).getType());
        s.onUnbind(null);
        c.moveToState(Lifecycle.State.DESTROYED);
    }
    @Test public void yuzeyGelirGiderYansitmaSurer() {
        Mirror.start(projection(), () -> {});
        Surface one = new Surface(new SurfaceTexture(0)), two = new Surface(new SurfaceTexture(1));
        Mirror.attach(one, 800, 480, 160);
        verify(vd).resize(800, 480, 160); verify(vd).setSurface(one);
        Mirror.detach();
        verify(vd).setSurface(null);
        assertTrue(Mirror.running()); assertFalse(Mirror.onCar());
        Mirror.attach(two, 1920, 720, 200);
        verify(vd).setSurface(two);
        verify(mp, times(1)).createVirtualDisplay(any(), anyInt(), anyInt(), anyInt(), anyInt(), any(), any(), any());
        Mirror.stop();
        verify(vd).release(); verify(mp).stop(); assertFalse(Mirror.running());
    }
    @Test public void sistemDurdurursaTemizKapanir() {
        boolean[] ended = {false};
        Mirror.start(projection(), () -> ended[0] = true);
        org.mockito.ArgumentCaptor<MediaProjection.Callback> cb = org.mockito.ArgumentCaptor.forClass(MediaProjection.Callback.class);
        verify(mp).registerCallback(cb.capture(), any());
        cb.getValue().onStop();
        assertTrue(ended[0]); assertFalse(Mirror.running());
    }
    @Test @Config(sdk = 35, qualifiers = "w390dp-h844dp-xhdpi") @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
    public void ekranGoruntusu() throws Exception {
        MainActivity a = Robolectric.buildActivity(MainActivity.class).setup().get();
        View v = a.getWindow().getDecorView();
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        try (java.io.FileOutputStream o = new java.io.FileOutputStream("build/ekran.png")) { b.compress(Bitmap.CompressFormat.PNG, 100, o); }
        View last = ((android.view.ViewGroup) ((android.view.ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0)).getChildAt(0);
        assertTrue(last.getHeight() > 0);
    }
    @Test public void telefonEkraniAcilirVeKaynagiUyarir() {
        MainActivity a = Robolectric.buildActivity(MainActivity.class).setup().get();
        assertEquals(View.VISIBLE, a.findViewById(R.id.warn).getVisibility());
        assertEquals("Yansıtmayı başlat", ((Button) a.findViewById(R.id.go)).getText().toString());
        a.findViewById(R.id.go).performClick();
        assertNotNull(shadowOf(a).getNextStartedActivityForResult());
        assertTrue(((TextView) a.findViewById(R.id.status)).getText().toString().contains("bağlı değil"));
    }
}
