# دليل نشر موقع Clinique KARA Oran مباشرة عبر لوحة تحكم Cloudflare (بدون PowerShell أو Wrangler CLI أو GitHub)

يشرح هذا الدليل خطوات النشر المباشر للموقع الكامل (الواجهة + مسارات الخادم `/api/referrals` و`/api/bookings` + لوحة `/admin`) عبر **متصفح الويب فقط** من خلال **Cloudflare Pages Direct Upload**.

> **ملاحظة مهمة جداً:**
> حزمة النشر الجاهزة هي الملف المضغوط **`clinique-kara-oran-pages-direct-upload.zip`**، وهو يحتوي مسبقاً على البناء النهائي المطلوب للرفع المباشر:
> - `index.html` ومجلد `assets/` (الواجهة المبنية والصور)
> - `_worker.js` (كود الخادم المجمّع بالكامل بصيغة Cloudflare Pages Advanced Mode، ويتضمن تلقائياً مسارات `/api/referrals` و`/api/bookings`)
> - `_routes.json` (لتوجيه `/api/*` إلى `_worker.js` وباقي المسارات كـ SPA)
> - **لا يحتوي الملف المضغوط على أي مفتاح سري (`SUPABASE_SECRET_KEY`).**

---

## الخطوة 1: رفع ملف ZIP مباشرة من متصفح Cloudflare Dashboard

1. سجّل الدخول إلى حسابك في **[Cloudflare Dashboard](https://dash.cloudflare.com/)**.
2. من القائمة الجانبية اختر **Compute (Workers)** ← **Workers & Pages** (أو **Workers & Pages** مباشرة).
3. اضغط زر **Create** (أو **Create application**).
4. اختر تبويب **Pages**، ثم اضغط **Get started** بجانب **Direct Upload / Upload assets** *(وليس Connect to Git)*.
5. أدخل اسم المشروع (مثلاً `clinique-kara-oran`) واضغط **Create project**.
6. اسحب ملف **`clinique-kara-oran-pages-direct-upload.zip`** وأفلته مباشرة في مربع الرفع (أو اضغط **Select from computer** واختر ملف الـ ZIP كما هو **دون فك ضغطه**).
   - *(ملاحظة: إذا قمت بفك ضغطه، ارفع المجلد الذي يحتوي مباشرةً على `_worker.js` و`index.html` في جذره).*
7. انتظر اكتمال رفع الملفات ثم اضغط **Deploy site**.

---

## الخطوة 2: إضافة `SUPABASE_SECRET_KEY` في أسرار Cloudflare Dashboard وتفعيله

بعد أول نشر، يجب إضافة المفتاح السري لقاعدة بيانات Supabase داخل إعدادات المشروع حتى تعمل نقاط النهاية `/api/referrals` و`/api/bookings`:

1. داخل مشروعك في Cloudflare Pages، افتح تبويب **Settings** ← **Variables and Secrets** (أو **Environment variables**).
2. تأكد من اختيار بيئة **Production** (ويمكنك تكرار الخطوة لـ **Preview** إذا لزم الأمر)، ثم اضغط **Add**:
   - **Type:** اختر **Secret** (أو فعّل خيار **Encrypt**).
   - **Variable name:** `SUPABASE_SECRET_KEY`
   - **Value:** الصق المفتاح السري من **Supabase Dashboard → Project Settings → API Keys**.
   - *(ملاحظة: رابط المشروع `https://peqphgrphxrbtdvqgfyp.supabase.co` مضبوط افتراضياً داخل `_worker.js`، ويمكنك أيضاً إضافة متغير عادي `SUPABASE_URL` بنفس الرابط إذا رغبت).*
3. **إشعارات البريد الإلكتروني عبر Resend (اختياري):** إذا أردت تفعيل إرسال إشعارات بريدية تلقائية، أضف الأسرار التالية بنفس الطريقة:
   - `RESEND_API_KEY` (نوع Secret)
   - `REFERRAL_EMAIL`
   - `BOOKING_RECIPIENT_EMAIL`
   - `RESEND_FROM_EMAIL`
4. اضغط **Save**.
5. **خطوة أساسية جداً لتفعيل السر بعد حفظه:**
   في Cloudflare Pages، لا تنطبق متغيرات البيئة الجديدة على النشر السابق إلا بعد إعادة النشر:
   - افتح تبويب **Deployments**.
   - بجانب أحدث نشر، اضغط أيقونة النقاط الثلاث **`...`** ← اختر **Retry deployment** (أو ارفع ملف الـ ZIP مجدداً عبر **Create deployment**).

---

## الخطوة 3: قاعدة بيانات Supabase (ملاحظة هامة)

- الجداول الحالية (`public.staff_users` و`public.referrals` و`public.bookings`) موجودة مسبقاً في مشروع Supabase، **لا تقم بإعادة تشغيل `001_create_referrals.sql` أو حذف أي جدول**.
- **توصية أمنية اختيارية:** إذا أردت إغلاق صلاحية القراءة العامة (`anon`) على جدول `public.bookings` مثل باقي الجداول، شغّل محتوى `supabase/migrations/002_harden_bookings_rls.sql` في **Supabase SQL Editor** (لا يحذف أي بيانات ولا يعدّل الأعمدة).
- تأكد من أن حسابات الموظفين في **Supabase → Authentication → Users** مؤكّدة (**Confirmed**) ومضافة في `public.staff_users`.

---

## الخطوة 4: اختبار الموقع المنشور على رابط `*.pages.dev`

1. افتح الرابط الذي يعرضه Cloudflare (مثل `https://clinique-kara-oran.pages.dev`).
2. تحقق من عمل الواجهة بالفرنسية والعربية (`RTL`) وظهور جميع الصور وأرقام الهاتف.
3. افتح صفحة المواعيد `/#/rendez-vous` وتأكد من ظهور تقويم Calendly.
4. أرسل إحالة طبية تجريبية من نموذج **"Je suis médecin (Adresser un malade)"**:
   - يجب أن يظهر الرقم المرجعي `KARA-REF-2026-...` بعد تأكيد الحفظ في Supabase.
5. افتح `/admin` مباشرة (وأعد تحميل الصفحة للتحقق من عمل SPA routing):
   - سجّل الدخول بحساب موظف معتمد، وتأكد من ظهور الإحالة وإمكانية تحديث حالتها وملاحظاتها.
6. افتح نافذة متصفح خاصة (Incognito) وتأكد من عدم إمكانية وصول أي زائر غير مسجل الدخول إلى بيانات المرضى.
7. لربط نطاق مخصص مثل `karaclinique.com`: من تبويب **Custom domains** داخل مشروع Pages اضغط **Set up a custom domain**.
