# زِمام

موقع لترتيب اليوم والمهام والمصروفات. صفحة واحدة (`index.html`) تعمل على GitHub Pages، والبيانات والحسابات على Supabase.

## المكونات
- `index.html`: الواجهة كاملة.
- `manifest.webmanifest` و `icon-*.png`: للتثبيت على الشاشة الرئيسية.
- `supabase/functions/zimam-ai`: دالة تحويل الصوت لنص وتوزيع الكلام على الأقسام.

## قاعدة البيانات (مشروع tanafus)
- `zm_state`: صف واحد لكل مستخدم فيه بياناته، محمي بـ RLS.
- `zm_ai_usage`: عدّاد يومي لاستخدام الذكاء لكل مستخدم.

## أسرار الدالة (Edge Function Secrets)
- `OPENAI_API_KEY` مطلوب.
- اختياري: `ZIMAM_LLM_MODEL`، `ZIMAM_STT_MODEL`، `ZIMAM_DAILY_LIMIT` (الافتراضي 80 طلب يومياً لكل مستخدم).

## الحسابات والإدارة
- `zm_members`: يسجّل كل من دخل زِمام وتاريخ آخر دخول.
- `zm_admins`: مدراء الموقع. لإضافة مدير: `insert into public.zm_admins (user_id) values ('<id>');` من SQL Editor.
- `zm_admin_members()`: يرجع معلومات التسجيل فقط (الاسم، الإيميل، التواريخ) ولا يقرأ `zm_state`، ويرفض أي حساب غير مدير.
