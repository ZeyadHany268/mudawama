# مُداومة

متابع عادات وعبادات يومي، بيشتغل كتطبيق PWA على الموبايل واللابتوب.

- العادات الأساسية جاهزة: الصلوات الخمس، أذكار الصباح والمساء، ورد القرآن — وتقدر تضيف عاداتك.
- داشبورد: سلسلة الالتزام الحالية وأطول سلسلة، نسبة الالتزام آخر ٣٠ يوم، خريطة ١٢ أسبوع، الالتزام حسب يوم الأسبوع، ترند أسبوعي، وأضعف عادة.
- البيانات على الجهاز في IndexedDB (شغال أوفلاين). المزامنة بين الأجهزة اختيارية عبر مشروع Supabase مجاني — السكريبت في `supabase/schema.sql` وفي شاشة الإعدادات.

## التشغيل

```bash
npm install
npm run dev
```

## البناء

```bash
npm run build
```

الموقع بيتنشر تلقائيًا على GitHub Pages من فرع `main`.

## التقنيات

React 19 + TypeScript + Vite، بدون مكتبات UI أو رسم خارجية. الرسوم كلها SVG مكتوبة بإيدنا، والتخزين IndexedDB مباشرة.

## أندرويد

التطبيق مغلّف بـ Capacitor (app id `com.zeyadhany.mudawama`). سير العمل `.github/workflows/android.yml` بيبني APK موقّع على كل دفعة لـ`main` ويرفعه على ريليز اسمه `android-latest`:

https://github.com/ZeyadHany268/mudawama/releases/tag/android-latest

مفتاح التوقيع مش في الريبو. بيتحط في أسرار الريبو (Actions secrets) وبس، والـworkflow بيفكّه وقت البناء:

`KEYSTORE_BASE64` · `KEYSTORE_PASSWORD` · `KEY_ALIAS` · `KEY_PASSWORD`

لو الأسرار دي مش موجودة، الـworkflow بيتخطى بناء الـAPK ويكمّل عادي — الصفحات على GitHub Pages مش متأثرة.

البناء محليًا:

```bash
npm run build:app
npx cap sync android
cd android && ./gradlew assembleRelease
```
