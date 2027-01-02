// إعدادات مشروع Firebase (mediverse-mnu)
export const firebaseConfig = {
  apiKey: "AIzaSyDrMaiBpMGzJs_rght1BzRqIBrzGnG_q4U",
  authDomain: "mediverse-mnu.firebaseapp.com",
  projectId: "mediverse-mnu",
  storageBucket: "mediverse-mnu.firebasestorage.app",
  messagingSenderId: "345090201406",
  appId: "1:345090201406:web:96a618eaa6ef1cab82be6f"
};
// رفع الملفات المباشر عبر Cloudinary (مجاني). املأي القيمتين بعد إنشاء الحساب.
export const cloudinary = {
  cloudName: "PASTE_CLOUD_NAME",
  uploadPreset: "PASTE_UNSIGNED_PRESET"
};
// true = رفع الصور والملفات والفيديو (محتاج تفعيل Cloud Storage). false = لينكات فقط.
export const enableUploads = false;

// إشعارات حتى والتطبيق مقفول (Firebase Cloud Messaging + Cloudflare Worker).
// vapidKey: Firebase Console > Project settings > Cloud Messaging > Web Push certificates > Generate key pair
// endpoint: رابط الـ Worker بعد النشر، مثال https://mediverse-push.YOURNAME.workers.dev
export const push = {
  vapidKey: "BO3YaU6DFmVzG42Cwuk0XNKaZs7UDDapsadZg92fgAErNi2SuX1RG6xJA8imLivC6jmgz7NuLhZYEzZ4XQfamnM",
  endpoint: "https://mediverse-push.rahmaghanem58.workers.dev"
};
