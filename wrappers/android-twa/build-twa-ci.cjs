'use strict';

// Membangun APK TWA bertanda tangan di CI. Semua nilai rahasia & versi wajib datang dari env,
// tanpa nilai cadangan: keystore yang berganti membuat APK tidak bisa di-update di HP pengguna.
const fs = require('fs');
const path = require('path');
const {
  AndroidSdkTools,
  Config,
  ConsoleLog,
  GradleWrapper,
  JdkHelper,
  TwaGenerator,
  TwaManifest,
} = require('@bubblewrap/core');

const OUTPUT_APK_NAME = 'FTK-UIMSYA-Android.apk';

function requireEnv(name) {
  const value = (process.env[name] || '').trim();
  if (!value) {
    throw new Error(`Variabel lingkungan ${name} wajib diisi.`);
  }
  return value;
}

function parseVersionCode(raw) {
  const code = Number(raw);
  if (!Number.isInteger(code) || code < 1) {
    throw new Error(`APP_VERSION_CODE harus bilangan bulat positif, diterima: "${raw}".`);
  }
  return code;
}

async function main() {
  const workDir = __dirname;
  const log = new ConsoleLog('twa-ci-build');

  const javaHome = requireEnv('JAVA_HOME');
  const androidSdkPath = (process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || '').trim();
  if (!androidSdkPath) {
    throw new Error('Variabel lingkungan ANDROID_SDK_ROOT atau ANDROID_HOME wajib diisi.');
  }
  const keystorePassword = requireEnv('ANDROID_KEYSTORE_PASSWORD');
  const keyPassword = requireEnv('ANDROID_KEY_PASSWORD');
  const keyAlias = requireEnv('ANDROID_KEY_ALIAS');
  const versionName = requireEnv('APP_VERSION_NAME');
  const versionCode = parseVersionCode(requireEnv('APP_VERSION_CODE'));

  const rawManifest = JSON.parse(fs.readFileSync(path.join(workDir, 'twa-manifest.json'), 'utf8'));
  rawManifest.signingKey = { ...rawManifest.signingKey, alias: keyAlias };
  rawManifest.appVersionName = versionName;
  rawManifest.appVersionCode = versionCode;

  const manifest = new TwaManifest(rawManifest);
  const validationError = manifest.validate();
  if (validationError) {
    throw new Error(`twa-manifest.json tidak valid: ${validationError}`);
  }

  const keystorePath = path.resolve(workDir, manifest.signingKey.path);
  if (!fs.existsSync(keystorePath)) {
    throw new Error(`Berkas keystore tidak ditemukan: ${keystorePath}`);
  }

  log.info(`Membuat proyek Gradle TWA ${manifest.packageId} versi ${versionName} (${versionCode})...`);
  await new TwaGenerator().createTwaProject(workDir, manifest, log);

  const config = new Config(javaHome, androidSdkPath);
  const jdkHelper = new JdkHelper(process, config);
  const androidSdkTools = await AndroidSdkTools.create(process, config, jdkHelper, log);
  const gradleWrapper = new GradleWrapper(process, androidSdkTools, workDir);

  log.info('Menjalankan Gradle assembleRelease...');
  await gradleWrapper.assembleRelease();

  const releaseDir = path.join(workDir, 'app', 'build', 'outputs', 'apk', 'release');
  const unsignedApk = fs.readdirSync(releaseDir).find((file) => file.endsWith('.apk'));
  if (!unsignedApk) {
    throw new Error(`Tidak ada APK di ${releaseDir}`);
  }

  const alignedApk = path.join(workDir, 'app-release-aligned.apk');
  const signedApk = path.join(workDir, OUTPUT_APK_NAME);
  fs.rmSync(alignedApk, { force: true });
  fs.rmSync(signedApk, { force: true });

  log.info(`Menyelaraskan ${unsignedApk}...`);
  await androidSdkTools.zipalign(path.join(releaseDir, unsignedApk), alignedApk);

  log.info(`Menandatangani ${OUTPUT_APK_NAME}...`);
  try {
    await androidSdkTools.apksigner(
      keystorePath,
      keystorePassword,
      keyAlias,
      keyPassword,
      alignedApk,
      signedApk
    );
  } finally {
    fs.rmSync(alignedApk, { force: true });
  }

  const { size } = fs.statSync(signedApk);
  if (size <= 0) {
    throw new Error(`APK bertanda tangan kosong: ${signedApk}`);
  }
  log.info(`APK siap: ${signedApk} (${size} byte)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
