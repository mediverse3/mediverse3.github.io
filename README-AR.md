# Mediverse – موقع مستقل على Firebase (جوجل)

الموقع ده ملفات ثابتة + قاعدة بيانات مشتركة (Firestore) + دخول بحساب جوجل. بعد ما ترفعيه بيبقى ليه لينك زي `https://اسم-مشروعك.web.app` ويشتغل من غير Claude.

## الخطوات (مرة واحدة، من كمبيوتر)

1. ادخلي https://console.firebase.google.com بحساب جوجل واعملي **Add project** (مثلًا `mediverse-mnu`).
2. **Build > Authentication > Get started > Sign-in method > Google > Enable**، واختاري إيميل الدعم.
3. **Build > Firestore Database > Create database**. اختاري **Production mode** وأقرب منطقة.
4. **Project settings (⚙) > Your apps > Web (</>)**، سجلي تطبيق، وانسخي `firebaseConfig`.
5. افتحي ملف `firebase-config.js` والصقي القيم مكان `PASTE_HERE`.
6. **التيم (Editors):** في Firestore اعملي Collection اسمه `admins`. لكل واحد من التيم (وإنتي) اعملي Document، **الـ Document ID هو الإيميل بحروف صغيرة** (مثال `rahma@gmail.com`) وحطي أي حقل (مثلًا `role` = `editor`).
7. **النشر:** ثبتي Node.js، وبعدين في الترمنال جوه فولدر الموقع:
   ```
   npm install -g firebase-tools
   firebase login
   firebase use --add        # اختاري المشروع
   firebase deploy --only hosting,firestore:rules
   ```
   اللينك هيطلع في الآخر.
8. افتحي اللينك، سجلي دخول بجوجل، واختاري يوزرنيم.

## رفع الصور والملفات والفيديو (اختياري)
- الإعداد الافتراضي `enableUploads = false`: تقدري تضيفي **لينكات** (يوتيوب بيتعرض جوه الصفحة، أو درايف أو أي لينك).
- لو عايزة رفع مباشر: فعّلي **Storage** من لوحة Firebase (جوجل ممكن تطلب تفعيل خطة الدفع حسب سياستها الحالية، راجعي الصفحة وقت التفعيل)، وغيري `enableUploads` لـ `true`، وبعدين `firebase deploy --only hosting,storage`.

## تنزيله على الموبايل
افتحي اللينك من المتصفح واختاري **Add to Home Screen** (أو **Install app**). عندنا manifest وأيقونة، فبيتثبت كتطبيق.

## الصلاحيات
- أي حد مسجل بجوجل (إيميل مؤكد) يقدر يشوف المحتوى ويبعت رسايل للتيم وتتسجل نتايجه.
- اللي إيميله في `admins` يضيف ويمسح المحتوى، ويشوف صندوق الرسايل ويرد "Team".
- لو عايزة تقصري الدخول على إيميلات الدفعة بس، قولي ونضيف قائمة مسموح لها.

## تنبيهات
- لو الدخول بالـ popup فشل على الموبايل، الموقع بيجرب redirect لوحده.
- في Firebase Hosting، لازم الدومين يكون ضمن **Authentication > Settings > Authorized domains** (web.app مضاف تلقائيًا).
- روابط الملفات المرفوعة بتفضل شغالة لأي حد معاه اللينك.

## رفع الملفات (Cloudinary + فولدر files)
- أي ملف لحد ١٠ ميجا: من صفحة Owner > File / image / video / link > اختاري الملف. (محتاج Cloud name و Upload preset في firebase-config.js)
- أي ملف أكبر: ارفعيه في فولدر `files` على GitHub، وبعدين الصقي لينكه في Owner كـ link.
- تسمية مقترحة: الموديول - النوع - المحاضرة (مثال: HIC - Summary - L1).
