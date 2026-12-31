// Après « npx cap add android » : icônes, nom, notification du GPS, couleurs
import { cpSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
const res = 'android/app/src/main/res';
cpSync('native/res', res, { recursive: true });
writeFileSync(`${res}/values/ic_launcher_background.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#FF3D1F</color></resources>\n');
const strings = `${res}/values/strings.xml`;
let s = readFileSync(strings, 'utf8');
s = s.replace('</resources>', `    <string name="capacitor_background_geolocation_notification_channel_name">Service chauffeur</string>
    <string name="capacitor_background_geolocation_notification_icon">drawable/ic_tracking</string>
    <string name="capacitor_background_geolocation_notification_color">#FF3D1F</string>
</resources>`);
writeFileSync(strings, s);
console.log('Android personnalisé', existsSync(`${res}/mipmap-anydpi-v26`) ? '(icône adaptative)' : '');
