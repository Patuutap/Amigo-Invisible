const configUrl = new URL('./firebase.config.js', import.meta.url);
const response = await fetch(configUrl);
if (!response.ok) {
  throw new Error('No se pudo cargar la configuración de Firebase');
}

let source = await response.text();
const appSdkUrl = source.match(/import\s*\{\s*initializeApp\s*\}\s*from\s*["']([^"']+)["']/)?.[1];
if (!appSdkUrl) {
  throw new Error('La configuración de Firebase no es válida');
}

source = source.replace(/^\s*<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '');
source += '\nexport { app };\n';
const moduleUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
const { app } = await import(moduleUrl);
const sdkBase = appSdkUrl.slice(0, appSdkUrl.lastIndexOf('/'));
const authSdk = await import(`${sdkBase}/firebase-auth.js`);
const firestoreSdk = await import(`${sdkBase}/firebase-firestore.js`);

export const auth = authSdk.getAuth(app);
export const db = firestoreSdk.getFirestore(app);
export { authSdk, firestoreSdk };
