# دليل نشر موقع Clinique KARA Oran على Cloudflare Pages (من GitHub)

يشرح هذا الدليل خطوات رفع المشروع إلى **GitHub** ونشره مباشرة على **Cloudflare Pages** من جذر المستودع، مع عمل الواجهة ومسارات الخادم (`/api/referrals` و`/api/bookings`) ولوحة `/admin`.

---

## 1. إعدادات البناء في Cloudflare Pages (من جذر المستودع)

عند ربط مستودع GitHub بمشروع **Cloudflare Pages**، استخدم هذه الإعدادات بالضبط:

- **Framework preset:** `Vite` *(أو `None` — لا تختر `Hugo`)*
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory (اختياري):** اتركه فارغاً (أو `/`) — **لا تضع أي مجلد مثل `نسخ`**.

> **ماذا ينتج عن `npm run build`؟**
> ينتج تلقائياً داخل مجلد `dist/` في الجذر:
> - `dist/index.html` ومجلد `dist/assets/` (الواجهة المبنية والصور)
> - `dist/_worker.js` (كود Cloudflare Pages Worker المجمّع لمسارات `/api/referrals` و`/api/bookings`)
> - `dist/_routes.json` (توجيه `/api/*` إلى `_worker.js` وخدمة باقي المسارات كـ SPA)

---

## 2. إضافة `SUPABASE_SECRET_KEY` في Cloudflare Pages

1. افتح مشروعك في **Cloudflare Dashboard → Workers & Pages → \<project\> → Settings → Variables and Secrets**.
2. تحت **Production** (و**Preview** إذا لزم الأمر) أضف:
   - **Type:** Secret (مشفر / Encrypt)
   - **Variable name:** `SUPABASE_SECRET_KEY`
   - **Value:** المفتاح السري من **Supabase Dashboard → Project Settings → API Keys**.
   - *(ملاحظة: `SUPABASE_URL` مضبوط مسبقاً في `wrangler.jsonc` وفي `_worker.js` على `https://peqphgrphxrbtdvqgfyp.supabase.co`).*
3. *(اختياري)* لإشعارات البريد عبر Resend أضف: `RESEND_API_KEY` و`REFERRAL_EMAIL` و`BOOKING_RECIPIENT_EMAIL` و`RESEND_FROM_EMAIL`.
4. بعد حفظ الأسرار، نفّذ **Retry deployment** من تبويب **Deployments** إذا أضفتها بعد أول نشر.

---

## 3. قاعدة بيانات Supabase (ملاحظة هامة)

- الجداول الحالية (`public.staff_users` و`public.referrals` و`public.bookings`) موجودة مسبقاً في مشروع Supabase — **لا تقم بإعادة تشغيل `001_create_referrals.sql` أو حذف أي جدول**.
- *(اختياري موصى به)* لتعزيز أمان جدول `public.bookings` ضد القراءة العامة (`anon`)، نفّذ محتوى `supabase/migrations/002_harden_bookings_rls.sql` في **Supabase SQL Editor**.
- تأكد من أن حسابات الموظفين في **Supabase → Authentication → Users** مؤكّدة (**Confirmed**) ومضافة في `public.staff_users`.

---

## 4. حل خطأ `[UNRESOLVED_ENTRY] Cannot resolve entry module نسخ/index.html`

يظهر هذا الخطأ إذا كان مجلد المشروع أو إعداد **Root directory** في Cloudflare Pages يشير إلى مجلد غير موجود باسم `نسخ`، أو إذا رُفعت ملفات المشروع داخل مجلد فرعي باسم `نسخ/` في GitHub بدلاً من جذر المستودع.
- تأكد من أن `package.json` و`index.html` و`vite.config.ts` و`src/` و`worker/` و`shared/` و`public/` موجودة مباشرة في **جذر المستودع**، وأن حقل **Root directory** في Cloudflare Pages فارغ.
