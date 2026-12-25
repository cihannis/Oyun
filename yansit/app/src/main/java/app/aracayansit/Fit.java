package app.aracayansit;

/** Telefon görüntüsü araç ekranına oranı bozulmadan ortalanır; bu sınıf araçtaki noktayı telefondakine çevirir. */
final class Fit {
    final float scale, left, top;
    final int phoneW, phoneH;

    Fit(int carW, int carH, int phoneW, int phoneH) {
        this.phoneW = phoneW;
        this.phoneH = phoneH;
        scale = Math.min((float) carW / phoneW, (float) carH / phoneH);
        left = (carW - phoneW * scale) / 2;
        top = (carH - phoneH * scale) / 2;
    }

    /** Siyah kenara dokunulduysa null. */
    float[] toPhone(float x, float y) {
        float px = (x - left) / scale, py = (y - top) / scale;
        return px < 0 || py < 0 || px >= phoneW || py >= phoneH ? null : new float[] {px, py};
    }

    /** Araçtaki kaydırma toplamından telefondaki parmak hareketi: {x0, y0, x1, y1}. */
    float[] swipe(float distanceX, float distanceY) {
        float dx = limit(-distanceX / scale, phoneW * 0.8f), dy = limit(-distanceY / scale, phoneH * 0.7f);
        float cx = phoneW / 2f, cy = phoneH / 2f;
        return new float[] {cx - dx / 2, cy - dy / 2, cx + dx / 2, cy + dy / 2};
    }

    private static float limit(float v, float max) { return Math.max(-max, Math.min(max, v)); }
}
