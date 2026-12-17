<div align="center" dir="rtl">

![شعار LyricsFlow](main/images/banner.png)

# LyricsFlow

**مشغّل موسيقى عالي الدقة للويب وسطح المكتب مع كلمات متزامنة كلمةً بكلمة، وخلفيات أغلفة متحركة، وتجربة استكشاف مستوحاة من Apple Music، ونظام تصميم AeroUI الزجاجي.**

[![الترخيص](https://img.shields.io/badge/License-AGPL--3.0-blue)](LICENSE)
[![الموقع المباشر](https://img.shields.io/badge/Live-trylyricsflow.com-fa2d48)](https://trylyricsflow.com)
[![المنصات](https://img.shields.io/badge/Platform-Web%20%7C%20Electron-1c1c1e)](#تطبيق-سطح-المكتب-electron)

[English](README.md) | **العربية**

</div>

---

<div dir="rtl">

## معاينة التطبيق

<div align="center">

<video src="main/images/preview-ar.mp4" controls autoplay loop muted playsinline width="90%"></video>

</div>

---

## نظرة عامة

**LyricsFlow** هو مشغّل موسيقى سريع وخفيف مصمم لتقديم تجربة كلمات متزامنة سلسة مع توهّج وتكبير على مستوى المقاطع الصوتية، وخلفيات متدرجة ديناميكية مستخرجة من ألوان غلاف الألبوم، وأغلفة متحركة، وتجربة تصفّح ومكتبة متكاملة دون الاعتماد على أطر عمل ثقيلة أو AMLL.

> **ملاحظة:** يستلهم LyricsFlow بعض الأفكار من [Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics)، ولا يستخدم **AMLL** (Apple Music Lyrics Library). كما يعتمد وضع ملء الشاشة للكلمات على نسخة معدّلة من مشروع **[yourLyrics](https://github.com/nurislamaibekuly)** (الإصدار الكلاسيكي لـ Electron من تطوير `nurislamaibekuly` على GitHub).

---

## المميزات الرئيسية

### الواجهة والتصميم
- **تصميم مستوحى من Apple Music**: شريط جانبي أنيق (`الرئيسية`، `البحث`، `جديد`، `تنزيل`، `رفع محلي`، `المكتبة`، `قوائم التشغيل`)، وقوائم تحريرية أفقية، وتجربة متجاوبة للهواتف.
- **AeroUI و Solarium Liquid Glass**: تأثير زجاجي ناعم وحركات فيزيائية سلسة وقوائم شفافة.
- **خلفيات ديناميكية** (`js/dynamic-bg.js`): تدرجات لونية حيّة مستخلصة تلقائيًا من غلاف الألبوم.
- **أغلفة متحركة** (`js/animated-art.js`): دعم الأغلفة المتحركة وخلفيات الفيديو.
- **خطوط yourLyrics**: استخدام حزمة خطوط `SF Pro Display` و `SF Arabic` و `SF Arabic Rounded` في كامل الواجهة (`main/fonts/`).

### الكلمات المتزامنة ووضع ملء الشاشة
- **مشغّل ملء الشاشة (yourLyrics)**: مدمج داخل `main/vendor/yourlyrics/` مع واجهة Solarium الزجاجية وتزامن فوري للكلمات.
- **دعم صيغ متعددة**: تحليل مباشر لملفات `.ttml` (`js/ttml-parser.js`) و `.lrc` والنصوص العادية مع دعم كامل للغة العربية والاتجاه من اليمين إلى اليسار (`js/is-rtl.js`، `js/arabic-metadata.js`).
- **مصادر متعددة للكلمات**: جلب تلقائي من Apple Music TTML و Musixmatch و Genius (`js/genius-service.js`) و LRCLIB و Netease وذاكرة المجتمع (`js/lyrics-cache-tools.js`).

### الصوت والمكتبة والاستكشاف
- **تبويب «جديد» (New)**: تصميم مطابق لصفحة `music.apple.com/kz/new` يضم البطاقات التحريرية العريضة وشبكة «أفضل الأغاني الجديدة» من 4 صفوف ورفوف الألبومات وقوائم التشغيل.
- **تشغيل الملفات المحلية**: سحب وإفلات ملفات MP3 و M4A و FLAC و WAV مع قراءة البيانات الوصفية (`js/metadata-parser.js`).
- **معادل صوتي 10 نطاقات** (`js/equalizer-presets.js`): إعدادات صوتية جاهزة بأسلوب Apple.
- **المكتبة والملفات الشخصية** (`js/library-manager.js`، `js/user-profile.js`): حفظ المفضلة، المضاف حديثًا، المثبّتات، وقوائم التشغيل.
- **الإضافات (Extensions)** (`js/extensions.js`، `EXTENSION_GUIDE.md`): نظام إضافات معزول مع أمثلة جاهزة في `extensions-examples/`.

### التضمين والمشاركة (GitHub Pages)
- **مشغّل مضمّن تفاعلي** (`embed.html`):
  - تضمين أغنية: `https://trylyricsflow.com/embed/song/<slug>/<id>`
  - تضمين ألبوم: `https://trylyricsflow.com/embed/album/<slug>/<id>`
- **دعم السمات**: أضف `?theme=light` أو `?theme=dark` لتخصيص المظهر.
- **مشاركة Discord و OpenGraph**: تدعم صفحات الأغاني والألبومات بطاقات `twitter:player` لعرض المشغّل المضمّن، بينما تستخدم صفحات الفنانين بطاقات تعريف قياسية.

---

## التشغيل المحلي

### تطبيق الويب (خادم ثابت)
لا يتطلب `main/` أي خطوة بناء:

```bash
cd main
npx serve
```

ثم افتح الرابط المحلي الظاهر في الطرفية (عادةً `http://localhost:3000`).

### تطبيق سطح المكتب (Electron)
من المجلد الرئيسي (`player-core/`):

```bash
npm install
npm start
```

---

## الشكر والتقدير

- **[yourLyrics](https://github.com/nurislamaibekuly)** من تطوير `nurislamaibekuly` — أساس مشغّل الكلمات بملء الشاشة والخطوط.
- **[Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics)** — مصدر إلهام لأفكار الكلمات المتزامنة.
- **[AeroUI](https://nurislamaibekuly.github.io/aeroui/)** — مكونات الواجهة الزجاجية والحركات الفيزيائية.

---

## الترخيص

مرخّص بموجب **GNU Affero General Public License v3.0**. راجع ملف [LICENSE](LICENSE) في المجلد الرئيسي للمشروع لمزيد من التفاصيل.

</div>
