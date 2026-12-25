package app.aracayansit;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.Switch;
import android.widget.TextView;
import androidx.car.app.connection.CarConnection;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.Observer;

public class MainActivity extends Activity {
    private static final int ASK = 7;
    private final Runnable refresh = this::show;
    private LiveData<Integer> car;
    private final Observer<Integer> onCar = t -> { carType = t; show(); };
    private int carType = CarConnection.CONNECTION_TYPE_NOT_CONNECTED;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.main);
        findViewById(R.id.go).setOnClickListener(v -> { if (Mirror.running()) stopService(new Intent(this, MirrorService.class)); else begin(); });
        findViewById(R.id.wide).setOnClickListener(v -> {
            boolean on = ((Switch) v).isChecked();
            getSharedPreferences("a", MODE_PRIVATE).edit().putBoolean("wide", on).apply();
            if (on && !Settings.canDrawOverlays(this)) startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            MirrorService.refreshWide();
        });
        findViewById(R.id.touch).setVisibility(getResources().getBoolean(R.bool.touch) ? View.VISIBLE : View.GONE);
        findViewById(R.id.touch).setOnClickListener(v -> { show(); touchSettings(); });
        car = new CarConnection(this).getType();
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
    }

    @Override protected void onStart() { super.onStart(); Mirror.listen(refresh); car.observeForever(onCar); }
    @Override protected void onResume() { super.onResume(); MirrorService.refreshWide(); show(); }
    @Override protected void onStop() { Mirror.unlisten(refresh); car.removeObserver(onCar); super.onStop(); }

    private void begin() {
        MediaProjectionManager m = getSystemService(MediaProjectionManager.class);
        startActivityForResult(Build.VERSION.SDK_INT >= 34 ? m.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay()) : m.createScreenCaptureIntent(), ASK);
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == ASK && res == RESULT_OK && data != null)
            startForegroundService(new Intent(this, MirrorService.class).putExtra(MirrorService.CODE, res).putExtra(MirrorService.DATA, data));
    }

    private void touchSettings() {
        if (TouchService.on()) { startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); return; }
        new AlertDialog.Builder(this).setTitle("Araçtan dokunma")
                .setMessage("Bunun için Android'in Erişilebilirlik izni gerekir. Uygulama bu izni yalnızca araç ekranındaki dokunuş ve kaydırmaları telefonda uygulamak için kullanır. Ekranındaki yazıları okumaz, hiçbir bilgi toplamaz ya da göndermez.\n\nAçılan listede “Araca Yansıt”ı bulup aç.")
                .setPositiveButton("Kabul et ve ayarları aç", (d, w) -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)))
                .setNegativeButton("Vazgeç", null).show();
    }

    static boolean fromPlay(Activity a) {
        try {
            PackageManager pm = a.getPackageManager();
            String who = Build.VERSION.SDK_INT >= 30 ? pm.getInstallSourceInfo(a.getPackageName()).getInstallingPackageName() : pm.getInstallerPackageName(a.getPackageName());
            return "com.android.vending".equals(who);
        } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    private void show() {
        TextView warn = findViewById(R.id.warn);
        warn.setVisibility(fromPlay(this) ? View.GONE : View.VISIBLE);
        warn.setText("Bu kopya Play Store üzerinden kurulmamış. Android Auto büyük olasılıkla araç ekranında göstermez.");
        boolean run = Mirror.running(), linked = carType == CarConnection.CONNECTION_TYPE_PROJECTION;
        ((TextView) findViewById(R.id.status)).setText(
                run && Mirror.onCar() ? "Telefonun ekranı şu anda araçta."
                : run ? (linked ? "Hazır. Araç ekranında Araca Yansıt simgesini aç." : "Yansıtma açık, araç bağlantısı bekleniyor.")
                : linked ? "Araç bağlı. Yansıtmayı başlatabilirsin." : "Araç bağlı değil. Telefonu araca bağla.");
        ((Button) findViewById(R.id.go)).setText(run ? "Yansıtmayı durdur" : "Yansıtmayı başlat");
        ((Switch) findViewById(R.id.wide)).setChecked(MirrorService.wide(this));
        ((Switch) findViewById(R.id.touch)).setChecked(TouchService.on());
    }
}
