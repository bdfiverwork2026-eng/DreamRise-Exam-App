# DreamRise Exam App — সম্পূর্ণ বাংলা Setup Reference

> Beginner note: সব ধাপ কম্পিউটারে করুন। মূল repository: https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App

## 0. প্রয়োজনীয় জিনিস
- Google Account, GitHub Account, কম্পিউটার, ইন্টারনেট।
- Node.js 20 LTS (Android workflow Node 20 ব্যবহার করে)।
- Service Account JSON তৈরি/ব্যবহারের সময় গোপনীয়তা বজায় রাখুন।

## 1. GitHub Fork
1. মূল repository খুলুন এবং Fork চাপুন।
2. নিজের account-এর fork-এ `web/`, `hub/`, `app/`, `tests/`, `.github/`, `firebase.json`, `firestore.rules`, `Firebase-Deploy.bat` আছে নিশ্চিত করুন।
3. Actions tab-এ গিয়ে প্রথমবার workflow enable করুন।

## 2. Firebase
1. https://console.firebase.google.com/ → Create project; Project ID লিখে রাখুন।
2. Authentication → Get started → Sign-in method → Email/Password এবং Anonymous Enable করুন।
3. Firestore Database → Create database → Production mode → মূল guide অনুযায়ী `asia-south1` (Mumbai)।
4. Hosting site তৈরি করুন; নিজের Site ID লিখে রাখুন। URL হবে `https://SITE_ID.web.app`।
5. Project settings → General → Your apps → Web app register করুন; `apiKey`, `authDomain`, `projectId`, `appId` সংগ্রহ করুন।
6. Authentication → Settings → Authorized domains-এ `SITE_ID.web.app` যোগ করুন।

## 3. Google Apps Script Hub
1. Google Drive-এ Google Sheet `DreamRise App Hub` তৈরি করুন।
2. Extensions → Apps Script খুলুন।
3. GitHub fork-এর `hub/hub.gs`-এর সম্পূর্ণ কোড `Code.gs`-এ বসান।
4. Apps Script Project Settings-এ `Show appsscript.json manifest file in editor` চালু করুন।
5. GitHub-এর `hub/appsscript.json` সম্পূর্ণ কপি করে Apps Script-এর manifest-এ বসান।
6. Firebase Project settings → Service accounts → Generate new private key থেকে JSON তৈরি করুন।
7. Sheet reload → `🎓 DreamRise App Hub` → `⚙️ প্রথম সেটআপ`; prompt-এ Service Account JSON-এর সম্পূর্ণ text এবং Firebase Web API Key দিন।
8. `👤 অ্যাডমিন যোগ করুন` থেকে email, কমপক্ষে ৮ অক্ষরের password ও নাম দিন।
9. `⏱️ স্বয়ংক্রিয় কাজ চালু করুন` চালান।
10. `🔎 সংযোগ পরীক্ষা` দিয়ে Firestore connection যাচাই করুন।
11. Apps Script → Deploy → New deployment → Web app; Execute as `Me`, Who has access `Anyone`; Deploy।
12. `/exec` URL কপি করে রাখুন। Browser-এ খুললে `DreamRise App Hub চালু আছে` দেখা উচিত।
13. Service Account JSON file নিরাপদে মুছে ফেলুন; GitHub-এ দেবেন না।

## 4. নিজের project অনুযায়ী ৩টি ফাইল পরিবর্তন
### `web/js/config.js`
বর্তমান source structure অনুযায়ী Firebase config ও Hub URL বসান:
```js
window.DR_CONFIG = {
  firebase: {
    apiKey: "YOUR_FIREBASE_WEB_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    appId: "YOUR_FIREBASE_WEB_APP_ID"
  },
  hubUrl: "YOUR_APPS_SCRIPT_WEB_APP_URL",
  brand: "DreamRise",
  studentDomain: "student.dreamrise.app"
};
```
`studentDomain` default রাখুন, যদি Hub source-এ একই constant পরিবর্তন না করেন।

### `firebase.json`
`hosting.site`-এ নিজের Hosting Site ID বসান। বাকি rewrite, headers, Firestore rules/indexes configuration অক্ষত রাখুন।

### `Firebase-Deploy.bat`
Deploy command-এর `--project dreamrise-exam`-এ নিজের Firebase Project ID দিন:
```bat
call firebase deploy --only hosting,firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

সব পরিবর্তন Commit changes করুন।

## 5. Website Deploy
### Windows
1. নিজের fork → Code → Download ZIP; Extract করুন।
2. Extracted root folder-এ `Firebase-Deploy.bat` আছে নিশ্চিত করুন।
3. Double-click করুন।
4. Login prompt এলে `Y` দিন; browser-এ সঠিক Google account দিয়ে login/Allow করুন।
5. Deploy সফল হলে `https://YOUR_SITE_ID.web.app` খুলুন।

### Mac/Linux
```bash
npm install -g firebase-tools
firebase login
firebase deploy --only hosting,firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

## 6. First exam
1. `https://YOUR_SITE_ID.web.app/admin` খুলুন।
2. Hub-এ তৈরি Admin email/password দিয়ে login করুন।
3. Settings-এ Hub connection status যাচাই করুন।
4. Batch তৈরি করুন।
5. Students bulk import করুন। মূল guide-এর row format: `নাম, জেলা, মোবাইল, ব্যাচের নাম`।
6. Exam → `+ নতুন পরীক্ষা`; Answer Setup sheet `.xlsx` upload অথবা প্রশ্ন paste করুন।
7. Preview, correct answers, marks, timer, negative marks ও batch যাচাই করুন।
8. Publish করে link কপি করুন।
9. বড় পরীক্ষার আগে কয়েকটি test account দিয়ে demo দিন।

## 7. Android APK
1. GitHub fork → Settings → Secrets and variables → Actions → Variables।
2. New repository variable: Name `APP_URL`, Value `https://YOUR_SITE_ID.web.app`।
3. Actions → `Android APK` → Run workflow।
4. Green checkmark হলে run খুলুন → Artifacts → `DreamRise-apk` download।
5. ZIP extract করে `DreamRise-debug.apk` test device-এ পরীক্ষা করুন।
6. Workflow default URL `https://dreamrise-app.web.app`; নিজের URL আলাদা হলে `APP_URL` Variable সেট করা জরুরি।

## 8. Troubleshooting
| সমস্যা | পরীক্ষা |
|---|---|
| Setup pending | `config.js` apiKey/appId |
| Hub URL missing | `config.js` hubUrl ও Apps Script deployment |
| PIN form নেই | Hub URL, Apps Script permissions, Auth |
| Hub Firestore error | Service Account project, Project ID, Web API Key |
| Admin login fail | Email/Password provider ও Hub admin creation |
| Deploy permission error | `Firebase-Deploy.bat` project ID ও `firebase login` |
| Wrong Hosting site | `firebase.json` hosting.site |
| Empty first list | Firestore index build হওয়ার জন্য অপেক্ষা |
| Android old URL | GitHub Actions `APP_URL` Variable |

## Security
- Service Account JSON/private key কখনো repository, chat, screenshot বা public Drive-এ রাখবেন না।
- Key Apps Script Script Properties-এ সংরক্ষণ করুন।
- ভুল করে key প্রকাশিত হলে revoke করে নতুন key তৈরি করুন।
- Student data ব্যক্তিগত; অপ্রয়োজনে প্রকাশ করবেন না।
- Apps Script Web App public endpoint; Hub code token যাচাই করে protected action নিয়ন্ত্রণ করে। Script editor access সীমিত রাখুন।

## Official project files
- [README](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/README.md)
- [Original setup](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/SETUP-BN.md)
- [Firebase config](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/web/js/config.js)
- [firebase.json](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/firebase.json)
- [Deploy script](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/Firebase-Deploy.bat)
- [Hub script](https://github.com/bdfiverwork2026-eng/DreamRise-Exam-App/blob/main/hub/hub.gs)
