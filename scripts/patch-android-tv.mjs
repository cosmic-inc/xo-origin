/**
 * patch-android-tv.mjs — Patches Capacitor AndroidManifest.xml & app/build.gradle
 * Enables universal Phone + Android Smart TV (Leanback) support, landscape orientation,
 * and hardware-accelerated WebGL2 rendering.
 */

import fs from 'node:fs';
import path from 'node:path';

export function patchManifestXml(xml) {
  let out = xml;

  if (!out.includes('android.hardware.touchscreen')) {
    out = out.replace(
      '<application',
      '    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n    <application'
    );
  }

  if (!out.includes('android.software.leanback')) {
    out = out.replace(
      '<application',
      '    <uses-feature android:name="android.software.leanback" android:required="false" />\n\n    <application'
    );
  }

  if (!out.includes('android:hardwareAccelerated')) {
    out = out.replace('<application', '<application android:hardwareAccelerated="true"');
  }

  if (!out.includes('LEANBACK_LAUNCHER')) {
    out = out.replace(
      /<category\s+android:name="android\.intent\.category\.LAUNCHER"\s*\/>/,
      '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />'
    );
  }

  if (!out.includes('android:screenOrientation')) {
    out = out.replace(
      '<activity',
      '<activity android:screenOrientation="sensorLandscape"'
    );
  }

  return out;
}

export function patchAppBuildGradle(gradle) {
  let out = gradle;
  if (!out.includes('abiFilters') && out.includes('defaultConfig {')) {
    out = out.replace(
      'defaultConfig {',
      'defaultConfig {\n        ndk { abiFilters "armeabi-v7a", "arm64-v8a", "x86_64" }'
    );
  }
  return out;
}

const isCli = import.meta.url === `file://${process.argv[1]}`;
if (isCli) {
  const root = process.cwd();
  const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  const gradlePath = path.join(root, 'android', 'app', 'build.gradle');

  if (fs.existsSync(manifestPath)) {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    fs.writeFileSync(manifestPath, patchManifestXml(raw), 'utf8');
    console.log('[XO Origin] Patched AndroidManifest.xml for Mobile + Android TV');
  }
  if (fs.existsSync(gradlePath)) {
    const raw = fs.readFileSync(gradlePath, 'utf8');
    fs.writeFileSync(gradlePath, patchAppBuildGradle(raw), 'utf8');
    console.log('[XO Origin] Patched android/app/build.gradle');
  }
}
