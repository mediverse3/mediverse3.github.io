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
