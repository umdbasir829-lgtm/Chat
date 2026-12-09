import fs from 'fs';
import path from 'path';

const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found. Run "npx cap add android" first.');
  process.exit(1);
}

let manifest = fs.readFileSync(manifestPath, 'utf8');

const requiredPermissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
  'android.permission.POST_NOTIFICATIONS',
];

for (const perm of requiredPermissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace(
      '<application',
      `    <uses-permission android:name="${perm}" />\n    <application`
    );
  }
}

if (!manifest.includes('android.hardware.camera')) {
  manifest = manifest.replace(
    '<application',
    `    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.microphone" android:required="false" />\n    <application`
  );
}

if (!manifest.includes('android:usesCleartextTraffic')) {
  manifest = manifest.replace(
    '<application',
    '<application\n        android:usesCleartextTraffic="true"'
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// Copy custom WhatsApp P2P PNG icon into Android mipmap launcher folders
const iconSrc = path.resolve(process.cwd(), 'public/pwa-192x192.png');
const resDir = path.resolve(process.cwd(), 'android/app/src/main/res');
if (fs.existsSync(iconSrc) && fs.existsSync(resDir)) {
  const mipmapDirs = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  for (const dir of mipmapDirs) {
    const targetDir = path.join(resDir, dir);
    if (fs.existsSync(targetDir)) {
      fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher.png'));
      fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher_round.png'));
      fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher_foreground.png'));
    }
  }
}

// Match Android launcher background color to WhatsApp green/dark theme
const bgColorsPath = path.join(resDir, 'values/ic_launcher_background.xml');
if (fs.existsSync(bgColorsPath)) {
  fs.writeFileSync(
    bgColorsPath,
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#00a884</color>\n</resources>\n',
    'utf8'
  );
}

console.log('Successfully configured AndroidManifest.xml and WhatsApp P2P Android launcher icons.');
