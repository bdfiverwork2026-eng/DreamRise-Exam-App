# DreamRise Exam App — সেটআপের ধাপ

সব কাজ **কম্পিউটারে** করবেন। পুরোনো সিস্টেম (`dreamrise-exam.web.app`) যেমন চলছে তেমনই চলবে — নতুন অ্যাপ আলাদা ঠিকানায় (`dreamrise-app.web.app`) উঠবে।

মোট সময় লাগবে প্রায় ৪০–৬০ মিনিট।

---

## ধাপ ১ — GitHub-এ রিপো (৫ মিনিট)
1. github.com → ডানে ওপরে **+ → New repository**
2. নাম: `DreamRise-Exam-App`, **Public** → **Create repository**
3. "uploading an existing file" লিংকে চাপুন → জিপ খুলে ভেতরের **সব ফাইল ও ফোল্ডার** টেনে আনুন (`.github` ফোল্ডারসহ) → **Commit changes**

> ⚠️ কোনো গোপন ফাইল (সার্ভিস অ্যাকাউন্টের JSON) কখনো GitHub-এ দেবেন না।

---

## ধাপ ২ — Firebase কনসোল (১০ মিনিট)
console.firebase.google.com → প্রজেক্ট **dreamrise-exam**

1. **Authentication** → Get started → **Sign-in method**:
   - **Email/Password** → Enable → Save
   - **Anonymous** → Enable → Save (লগইন ছাড়া "সবার জন্য" পরীক্ষার জন্য)
2. **Firestore Database** → Create database → **Production mode** → লোকেশন **asia-south1 (Mumbai)** → Enable
   (লোকেশন পরে বদলানো যায় না)
3. **Hosting** → নিচে **Add another site** → site ID: `dreamrise-app` → Add
4. ⚙️ **Project settings** → General → নিচে **Your apps** → **</>** (Web) → নাম `DreamRise App` → Register
   - যে কোড দেখাবে, তা থেকে `apiKey` আর `appId` কপি করুন
   - রিপোর `web/js/config.js` খুলে `PASTE_API_KEY` আর `PASTE_APP_ID`-এর জায়গায় বসান
5. **Authentication → Settings → Authorized domains** → Add domain → `dreamrise-app.web.app`

---

## ধাপ ৩ — Hub (১৫ মিনিট)
Hub হলো আমাদের একমাত্র সার্ভার: নম্বর হিসাব, মেধাতালিকা, PIN, ইমপোর্ট, ফর্ম, ব্যাকআপ।

1. Google Drive → নতুন Google Sheet → নাম **DreamRise App Hub**
2. **Extensions → Apps Script** → `Code.gs`-এর সব মুছে **hub/hub.gs**-এর পুরোটা পেস্ট
3. ⚙️ Project Settings → ☑️ Show "appsscript.json" → `appsscript.json`-এ **hub/appsscript.json**-এর লেখা বসান → সেভ
4. সার্ভিস অ্যাকাউন্টের চাবি:
   Firebase console → ⚙️ Project settings → **Service accounts** → **Generate new private key** → একটা JSON ফাইল নামবে
   > ⚠️ এই ফাইল মানে পুরো ডেটাবেসের চাবি। কাউকে দেবেন না, GitHub-এ দেবেন না। Hub-এ বসানোর পর ফাইলটা মুছে দিন।
5. শিটে ফিরে রিলোড → মেনু **🎓 DreamRise App Hub → ⚙️ প্রথম সেটআপ**
   - অনুমতি চাইলে: Continue → অ্যাকাউন্ট → Advanced → Go to… → Allow (তারপর মেনুটা আবার চাপুন)
   - JSON ফাইলটা Notepad-এ খুলে পুরো লেখা পেস্ট
   - এরপর **Web API Key** চাইবে: Project settings → General → "Web API Key"
6. মেনু **👤 অ্যাডমিন যোগ করুন** → আপনার ইমেইল, পাসওয়ার্ড (৮+ অক্ষর), নাম
7. মেনু **⏱️ স্বয়ংক্রিয় কাজ চালু করুন**
8. **Deploy → New deployment** → ⚙️ **Web app** → Execute as: **Me**, Who has access: **Anyone** → Deploy
   - **Deploy → Manage deployments** থেকে লম্বা **Web app URL** কপি করুন
   - ব্রাউজারে খুললে লেখা আসবে "DreamRise App Hub চালু আছে"
   - রিপোর `web/js/config.js`-এ `hubUrl: ""`-এর ভেতরে বসান (এক লাইনে)

---

## ধাপ ৪ — সাইট চালু (৫ মিনিট)
1. রিপোটা কম্পিউটারে রাখুন (GitHub → Code → Download ZIP, অথবা জিপের ফোল্ডারটাই)
2. `web/js/config.js`-এ apiKey, appId, hubUrl বসানো আছে কিনা দেখুন
3. ফোল্ডারে **Firebase-Deploy.bat** ডাবল ক্লিক
   - প্রথমবার লগইন জিজ্ঞেস করলে **Y** → ব্রাউজারে Google অ্যাকাউন্ট দিয়ে Allow
4. শেষে দেখাবে: `https://dreamrise-app.web.app`
5. প্রথমবার কয়েক মিনিট ইনডেক্স তৈরি হয়; এর মধ্যে কোনো তালিকা না এলে ৫ মিনিট পরে আবার দেখুন

> config.js বদলালে GitHub-এও আপডেট করুন (ফাইলটা আবার আপলোড)। এতে কোনো গোপন তথ্য নেই।

---

## ধাপ ৫ — প্রথম পরীক্ষা (১০ মিনিট)
`dreamrise-app.web.app/admin` → ধাপ ৩-এর ইমেইল-পাসওয়ার্ড দিয়ে লগইন

1. **সেটিংস** ট্যাব → "✅ Hub চালু আছে" দেখাচ্ছে কিনা
2. **ব্যাচ** → ব্যাচ বানান
3. **ছাত্র → একসাথে অনেকজন** → প্রতি লাইনে `নাম, জেলা, মোবাইল, ব্যাচের নাম`
   - ছাত্ররা প্রথমবার মোবাইল নম্বর দিয়ে ঢুকলে নিজের নাম লিখে PIN বানাবে
4. **পরীক্ষা → + নতুন পরীক্ষা**
   - পুরোনো শিটের **Answer Setup** ট্যাব Excel হিসেবে ডাউনলোড করে আপলোড করুন (File → Download → .xlsx), অথবা প্রশ্নের অংশ কপি করে পেস্ট করুন
   - প্রিভিউতে ভুল থাকলে লাল দেখাবে
   - সেটিংস → প্রকাশ → লিংক কপি করে গ্রুপে দিন

### সহকর্মী যোগ
অ্যাডমিন প্যানেল → **সেটিংস → নতুন অ্যাডমিন**। তাঁদের Google অনুমতি লাগবে না, শিট খুলতে হবে না।

### বড় ইভেন্ট (অ্যাপ ছাড়া)
পরীক্ষার কার্ডে **🔗 ফর্ম লিংক → ফর্ম বানান**। ফর্মে টাইমার/লক থাকে না, কিন্তু জমাগুলো ৫ মিনিট পরপর একই মেধাতালিকায় আসবে।

---

## ধাপ ৬ — Android অ্যাপ (APK) (১৫ মিনিট, বেশিরভাগ অপেক্ষা)
1. GitHub রিপো → **Actions** ট্যাব → প্রথমবার "I understand… enable" চাপুন
2. বাঁয়ে **Android APK** → **Run workflow** → Run
3. ৮–১২ মিনিট পর সবুজ টিক → রানটা খুলুন → নিচে **Artifacts → DreamRise-apk** ডাউনলোড
4. জিপ খুলে `DreamRise-debug.apk` ফোনে পাঠান → ইনস্টল ("Install unknown apps" অনুমতি দিতে হবে)

অ্যাপ লাইভ সাইটটাই খোলে, তাই সাইট আপডেট করলে অ্যাপে নতুন APK লাগে না।
Play Store-এ দিতে চাইলে পরে signed release লাগবে (Google-এর এককালীন $25) — তখন বলবেন, ধাপ দিয়ে দেব।

---

## বিনামূল্যের সীমা (জেনে রাখুন)
- Firestore প্রতিদিন **৫০,০০০ বার পড়া** আর **২০,০০০ বার লেখা** ফ্রি। ৩০০ জনের একটা পরীক্ষায় মোটামুটি ১৫–২৫ হাজার পড়া আর ৮–১২ হাজার লেখা লাগে। একই দিনে ৩০০ জনের দুটো পরীক্ষা চললে সীমার কাছে চলে যাবে।
- সীমা পার হলে সেদিনের বাকি সময় সাইট কাজ করবে না (পরের দিন আবার চালু)। কাছাকাছি গেলে Firebase কনসোল → Usage-এ দেখা যায়।
- প্রশ্নের ছবি Drive লিংক ("Anyone with the link") বা যেকোনো ওয়েব ছবির লিংকে রাখুন — Firebase Storage কার্ড ছাড়া পাওয়া যায় না।

## সমস্যা হলে
- **"সেটআপ বাকি আছে"** → config.js-এ apiKey বসানো হয়নি
- **"Hub লিংক বসানো হয়নি"** বা লগইনে PIN বানানোর বক্স আসছে না → config.js-এ hubUrl নেই/ভুল
- **নম্বর আসছে না** → Hub-এর মেনু 🔎 সংযোগ পরীক্ষা; ⏱️ স্বয়ংক্রিয় কাজ চালু আছে কিনা
- যেকোনো সমস্যায় স্ক্রিনশট পাঠান
