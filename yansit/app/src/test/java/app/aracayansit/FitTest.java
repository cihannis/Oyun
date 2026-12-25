package app.aracayansit;

import static org.junit.Assert.*;
import org.junit.Test;

public class FitTest {
    @Test public void dikTelefonOrtalanir() {
        Fit f = new Fit(1280, 720, 1080, 2400);
        assertArrayEquals(new float[] {540, 1200}, f.toPhone(640, 360), 0.5f);
        assertNull("siyah kenar", f.toPhone(100, 360));
        assertArrayEquals(new float[] {0, 0}, f.toPhone(f.left + 0.01f, 0.01f), 0.5f);
    }
    @Test public void yatayTelefonEniDoldurur() {
        Fit f = new Fit(1280, 720, 2400, 1080);
        assertEquals(0, f.left, 0.01);
        assertNull(f.toPhone(640, 10));
        assertArrayEquals(new float[] {1200, 540}, f.toPhone(640, 360), 0.5f);
    }
    @Test public void kaydirmaYonuVeSiniri() {
        float[] s = new Fit(1280, 720, 1080, 2400).swipe(0, 100); // parmak yukarı
        assertTrue(s[3] < s[1]);
        s = new Fit(1280, 720, 1080, 2400).swipe(-99999, 99999);
        for (int i = 0; i < 4; i += 2) { assertTrue(s[i] >= 0 && s[i] <= 1080); assertTrue(s[i + 1] >= 0 && s[i + 1] <= 2400); }
    }
}
