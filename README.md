# DreamRise Exam App

বাংলাদেশের ভর্তি-প্রস্তুতির জন্য বিনামূল্যের অনলাইন MCQ পরীক্ষার অ্যাপ — ওয়েব আর Android দুটোতেই।
A free online MCQ exam app for admission-test coaching in Bangladesh (web + Android).

**সেটআপের ধাপ:** [SETUP-BN.md](SETUP-BN.md)

## কী কী আছে
- **ছাত্র:** মোবাইল + PIN দিয়ে লগইন, নিজে নিবন্ধন (অ্যাডমিন অনুমোদন দেন), ড্যাশবোর্ড, আসন্ন পরীক্ষার কাউন্টডাউন, অগ্রগতির চার্ট, নোটিশ।
- **পরীক্ষা:** টাইমার ও নিজে থেকে জমা, উত্তর লক (OMR-এর মতো), ট্যাব বদলালে সতর্কবার্তা, বের হতে গেলে নিশ্চিতকরণ, কপি বন্ধ, নাম-নম্বরের জলছাপ, প্রশ্ন/অপশন এলোমেলো, সেকশন, ছবির প্রশ্ন, পরীক্ষার পরে বাড়তি প্রশ্ন, শেষ সময়ের পরে দিলে অনুশীলন।
- **রেজাল্ট:** জমা দেওয়ার সাথে সাথে নম্বর, সেকশনভিত্তিক হিসাব, মেধাতালিকা (শেষে নিজে থেকে / অ্যাডমিন প্রকাশ করলে / কখনো না), উত্তরপত্র ও ব্যাখ্যা (বই-স্টাইল প্রিন্ট/PDF), ফোন নম্বর দিয়ে রেজাল্ট খোঁজা।
- **অ্যাডমিন প্যানেল (`/admin`):** Excel/CSV বা Google Sheet থেকে কপি-পেস্ট করে পরীক্ষা তৈরি (প্রিভিউ ও ভুল ধরা), সব সেটিং, ব্যাচ, ছাত্র ইমপোর্ট, PIN রিসেট, রেজাল্ট (CSV/প্রিন্ট), প্রশ্নভিত্তিক বিশ্লেষণ, সময় বাড়ানো, আবার হিসাব, নোটিশ, ব্যাচ রিপোর্ট + WhatsApp, সহকর্মী অ্যাডমিন যোগ।
- **ঐচ্ছিক Google Form:** বড় ইভেন্টে অ্যাপ ছাড়া শুধু লিংক — ফর্মের জমাও একই মেধাতালিকায়।
- **Android অ্যাপ:** GitHub Actions নিজে APK বানায়; অ্যাপে স্ক্রিনশট বন্ধ।

## কাঠামো / Architecture
| অংশ | প্রযুক্তি | কাজ |
|---|---|---|
| `web/` | Firebase Hosting, Firestore, Firebase Auth (JS SDK) | পুরো সাইট — ছাত্র, পরীক্ষা, অ্যাডমিন |
| `firestore.rules` | Firestore Security Rules | কে কী পড়তে/লিখতে পারে — সঠিক উত্তর লুকানো, সময় শেষে লেখা বন্ধ |
| `hub/` | Google Apps Script + service account | নম্বর হিসাব, মেধাতালিকা, PIN সেট, ইমপোর্ট, ফর্ম, শিটে ব্যাকআপ |
| `app/` | Capacitor | Android APK (লাইভ সাইট খোলে) |
| `tests/` | Node, Playwright, Firestore emulator | Hub-এর লজিক, ব্রাউজারে পুরো অ্যাপ, নিরাপত্তার নিয়ম |

Everything runs on free tiers (Firebase Spark, Apps Script, GitHub Actions). No Cloud Functions: the
Hub is the only trusted server. Secrets (the service-account key) live only in the Hub's Script
Properties — never in this repository.

## Developing
```
cd tests && npm install && npx playwright install chromium
node hub.test.js          # Hub logic against an in-memory Firestore
node ui.test.js           # the whole app in Chromium (Hub code runs for real)
npx firebase emulators:exec --project demo-dreamrise --config ../firebase.json --only firestore "node rules.test.js"
```
`web/js/fb.js` is the only file that talks to Firebase; tests swap it for `tests/fb-mock.js`.

## License
MIT — see [LICENSE](LICENSE).
