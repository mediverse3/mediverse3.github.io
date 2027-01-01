تحديث منصة ميدفيرس — الحزمة الكاملة

الملفات اللي تترفع على github.com/mediverse3/mediverse3.github.io:
1) index.html  — الهوية الجديدة
2) app.js      — كل الخصائص (Polls، Announcements، Notes كتابة وخط يد، الكتاب بملاحظات، تنزيل الملفات، أوفلاين)
3) sw.js       — ملف جديد (service worker) لازم يترفع جنب app.js

خطوات الرفع:
1. Add file ← Upload files ← اسحبي index.html و app.js و sw.js مع بعض ← Commit changes
2. استني دقيقة، وبعدين اقفلي الموقع وافتحيه تاني (أو Ctrl+Shift+R) عشان الأوفلاين يشتغل

قواعد Firestore (مرة واحدة بس، ومفيش تغيير جديد في الحزمة دي):
- Firebase Console ← Firestore Database ← Rules
- الزقي محتوى firestore-rules-additions.txt جوه القوس الكبير
- Publish
- دالة isAdmin مكتوبة مرة واحدة بس — متكررهاش

الأوفلاين:
- أول زيارة على أي جهاز لازم نت. بعد كده الموقع بيفتح من غير نت.
- اللي اتفتح قبل كده (الموديولات، الإعلانات، الاستطلاعات) بيظهر من آخر نسخة محفوظة.
- زرار Save offline على أي ملف (والكتاب) بيخزنه على الجهاز، وبيتشال من Remove offline copy.
- اللي مش هينفع أوفلاين: تسجيل الدخول، والتصويت، وحفظ الملاحظات، ورفع الملفات.

ياهو: محتاج خطوة واحدة منك (ملف yahoo-steps-ar.txt في الشات).
