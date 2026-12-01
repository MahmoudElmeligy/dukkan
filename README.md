# Dukkan — Arabic grocery catalogue with quantity pricing

An English note on what this repo is. The full technical README is below, in Arabic.

**What it does:** supermarket / herbs / produce catalogue in Arabic RTL where the price is
computed per chosen quantity (50 g, 250 g, pieces). Cart, delivery-or-pickup checkout that
records the order on the server and opens WhatsApp with the full order, and an admin panel
for products, categories, branches, orders and settings, with image upload and resize.

**How it was tested:** browse / filter / search, quantity price maths against the cart
total, order creation (server record plus WhatsApp message), admin CRUD on products,
categories and branches, order status changes, image upload and resize, mobile layout,
dark mode, CSP headers.

**Demo-only:** 86 products with demo prices, no real branches, and the shop WhatsApp number
is the placeholder `201000000000`. Product photos are CC-licensed images from Wikimedia
Commons; the credits page in the site lists them and is kept here for licence compliance.

**Honest limits:** no online payment, no stock decrement, no customer accounts. One shared
admin password. All data lives in a single KV document. Order delivery depends on the shop
sending WhatsApp from its own number.

> Published copy. Cloudflare KV namespace ids in `wrangler.toml` are replaced with a
> placeholder, there are no secrets or `.env` files, and no real user data (registrations,
> orders, bookings, applications, CVs) is included. Demo/seed data is invented; where the
> original seed contained real contact details from public listings, they were replaced
> with placeholders.

---

# أسواق البلد — كتالوج أونلاين بمقاس مصري

سوبر ماركت وعطارة وخضار وفاكهة: ٨٦ صنف، **سعر محسوب على الكمية** (٥٠ جم، ٢٥٠ جم، قطعة…)، طلب على واتساب، وتوصيل بالاتصال بالعميل.
عربي RTL، تصميم من غير أي قالب جاهز، وصور منتجات حقيقية مجانية من ويكيميديا كومنز.

**الموقع:** https://dukkan.awel-shoghlana.workers.dev
**لوحة التحكم:** https://dukkan.awel-shoghlana.workers.dev/admin (مفيش لينك ليها في الموقع)
**مصادر الصور:** https://dukkan.awel-shoghlana.workers.dev/credits

تطوير: المهندس محمود المليجي.

## بيانات تجريبية — اقرا ده الأول

الموقع ده **مش متجر حقيقي شغال**، وهو عرض (demo) لصاحب متجر يقدر يبدأ منه.

- **٨٦ صنف** بأسعار بالجنيه المصري (سعر الوحدة + خطوة الكمية): بيانات عرض، والمسؤول يقدر يمسحها أو يعدلها من لوحة التحكم.
- **مفيش فروع مزروعة في الموقع**. تبويب «الفروع» فاضي، والمسؤول يضيف فروعه الحقيقية (اسم، محافظة، عنوان، واتساب). لحد ما يضيف فرع، كل الطلبات بتروح لرقم واتساب المتجر في الإعدادات.
- رقم واتساب المتجر الافتراضي `201000000000` رقم نموذج لازم يتبدل قبل أي استخدام حقيقي.
- شارة «نسخة تجريبية» ظاهرة في أول الصفحة، وبتختفي لما تتشال من الإعدادات.

## إيه اللي بيعمله

- **للزوار:** يتصفح الأصناف (بقالة، عطارة، خضار وفاكهة، ألبان، منظفات)، يفلتر بالتصنيف، يدور بالاسم، ويحدد **الكمية** من كل صنف (مثلا ٥٠ جم أو ٢٥٠ جم أو ٦ قطع) والسعر بيتحسب على طول قبل ما يضيف للسلة.
- **التوصيل:** في السلة يختار «توصيل للمنزل» أو «استلام من المحل». لو توصيل، لازم يكتب عنوانه ورقمه، والطلب بيتبعت للمتجر ومكتوب فيه إن الدليفري لازم يكلم العميل على رقمه. مفيش دفع أونلاين.
- **الطلب:** بيتسجل نسخة في السيرفر وبيتفتح واتساب برسالة فيها كل صنف بكميته وسعره والإجمالي وطريقة التسليم والعنوان.
- **للمسؤول:** يدخل بكلمة سر من `/admin`:
  - **الطلبات:** كل الطلبات، مع فلتر بالفرع وعدد طلبات كل فرع، تغيير الحالة (جديد / تم / ملغي) أو حذف.
  - **الفروع:** إضافة فرع حقيقي (اسم، محافظة، عنوان، واتساب، شغال/مقفول)، تعديل، إيقاف، حذف، وعدد طلبات كل فرع.
  - **المنتجات والخدمات:** إضافة وتعديل وإيقاف وحذف، **منتج أو خدمة**، مع وحدة البيع (كيلو/لتر/قطعة) وخطوة الكمية (٥٠/١٠٠/٢٥٠…)، **وتحديد صورة لكل منتج**: رابط صورة أو رفع صورة من الجهاز (بتتصغر لـ 640×480 قبل الحفظ).
  - **الإعدادات:** اسم المتجر، الوصف، شريط الإعلان، رقم واتساب احتياطي، وشارة النسخة التجريبية.

## المكدس

- **Cloudflare Workers** — السيرفر (`src/worker.js`, `src/core.mjs`)، مجاني، بدون أي خدمة مدفوعة.
- **Workers KV** — كل البيانات تحت مفتاح واحد `shop:v3`.
- **Static Assets** — `public/` بيتقدم من نفس الـ Worker (بما فيها `public/img/`).
- بدون أي مكتبات فرونت إند: HTML + CSS + JS عادي. الخطوط من Google Fonts (Cairo + El Messiri).

## الصفحات

| الصفحة | الوصف |
|---|---|
| `/` | الكتالوج + اختيار الفرع + السلة + إتمام الطلب |
| `/credits` | بيانات مصادر الصور ورخصها (لينك صغير في الفوتر، مش في القائمة) |
| `/admin` | لوحة المسؤول (`/admin.html` بيحول لـ `/admin`) |

## الـ API

| المسار | الوصف |
|---|---|
| `GET /api/shop` | إعدادات المتجر + الفروع الشغالة + المنتجات المتاحة |
| `GET /api/branches` | الفروع الشغالة بس |
| `POST /api/orders` | تسجيل طلب (`items` بعدد الخطوات + `fulfilment` + العنوان) ويرجّع رقم واتساب المتجر/الفرع ونص الرسالة |
| `POST /api/login` | دخول المسؤول (كوكي HttpOnly موقّع HMAC، ٨ ساعات) |
| `GET/POST/PUT/DELETE /api/products`, `/api/branches`, `/api/orders`, `/api/settings` | إدارة (محتاجة تسجيل دخول) |

الطلبات محدودة: ٢٠ طلب في الساعة لكل IP، و٨ محاولات دخول كل ربع ساعة.

## الصور والتراخيص

كل صور المنتجات (٨٦ صورة) من **ويكيميديا كومنز**، برخص **CC0 / ملكية عامة / CC BY / CC BY-SA** بس — مفيش أي صورة برخصة NC أو ND، ومفيش أي صورة مسحوبة من متجر أو موقع تجاري.
الصور محفوظة جوه الموقع نفسه في `public/img/` بمقاس ٨٠٠×٦٠٠ JPEG مضغوط، وبتتحمل بالتدريج (`loading="lazy"`).

- قائمة كل صورة بعنوانها الأصلي على كومنز ومصورها ورخصتها: صفحة `/credits` (مولّدة من `tools/photos.json`).
- ملف البيانات الكامل: `tools/photos.json` (id، العنوان، المصور، الرخصة، رابط الرخصة، رابط المصدر).
- سكربت التنزيل: `tools/fetch_photos.py` (بيتحقق من الرخصة قبل التنزيل، وبيقص الصورة ٨٠٠×٦٠٠).

رخصة CC BY / CC BY-SA بتلزم ذكر المصدر، عشان كده صفحة `/credits` موجودة بلينك صغير في الفوتر بدل ما تكون صفحة رئيسية.

بعض الأصناف اللي ملقيناش لها صورة مطابقة برخصة مسموحة **اتشالت** بدل ما تتحط صورة غلط — العدد النهائي ٨٦ صنف بعد الاستبعاد.

## تشغيل محلي / نشر

```bash
npm install
npx wrangler dev          # تشغيل محلي
npx wrangler deploy       # نشر
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET
```

## نقاط ضعف معروفة

- عناوين الفروع وأرقامها بيانات نموذج، لازم تتبدل قبل أي استخدام حقيقي.
- الطلب مش بيتأكد لوحده: لو العميل قفل واتساب قبل ما يبعت، السجل عند المسؤول بس.
- مفيش دفع أونلاين ولا حساب مخزون؛ الأسعار بتتحدد من لوحة التحكم.
- كل البيانات في مفتاح KV واحد، فالتحديثات المتزامنة (طلبين في نفس اللحظة) ممكن يضيع واحد منهم. مناسب لمتجر صغير، مش لحركة كبيرة.
- الأسعار محسوبة على الكمية بالكيلو/اللتر، فالكسر بيتقرب لأقرب قرش في الإجمالي.
- مفيش مصاريف توصيل محسوبة أونلاين: الدليفري بيتفق مع العميل على التليفون.
- الصور المرفوعة من لوحة التحكم بتتخزن Base64 جوه نفس مفتاح KV (حجم صغير، ٦٤٠×٤٨٠)، فمش مناسبة لصور كبيرة أو كثيرة.
