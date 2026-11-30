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
