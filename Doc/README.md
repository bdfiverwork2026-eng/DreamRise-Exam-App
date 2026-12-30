# DreamRise Exam App — Complete Documentation

এই package-এ DreamRise Exam App-এর beginner-friendly বাংলা setup documentation website রয়েছে।

## Files
- `index.html` — সম্পূর্ণ responsive documentation website; search, dark mode, step checklist, progress bar ও copy buttons আছে।
- `logo-dark.png` ও `logo-light.png` — মূল DreamRise project-এর logo assets।
- `mark.png` — মূল project-এর brand mark।
- `README.md` — এই documentation package প্রকাশের নির্দেশনা।
- `SETUP-BN.md` — Markdown format-এ সংক্ষিপ্ত setup reference।

## Website locally open
`index.html`-এ double-click করে Chrome/Edge-এ খুলুন।

## GitHub Pages-এ publish
1. GitHub-এ `dreamrise-docs` নামে নতুন repository তৈরি করুন।
2. এই package-এর সব ফাইল (`index.html`, `README.md`, `SETUP-BN.md`, `logo-dark.png`, `logo-light.png`, `mark.png`) root-এ upload করুন।
3. Repository → Settings → Pages খুলুন।
4. Build and deployment → Deploy from a branch।
5. Branch `main`, Folder `/(root)` নির্বাচন করে Save করুন।
6. GitHub Pages যে URL দেখাবে সেটি খুলে যাচাই করুন।

## গুরুত্বপূর্ণ project setup note
মূল DreamRise source repository-তে `firebase.json`-এর Hosting Site ID এবং `Firebase-Deploy.bat`-এর Firebase Project ID নির্দিষ্ট মানে সেট করা আছে। নিজের Firebase project ব্যবহার করলে:
- `web/js/config.js`-এ নিজের Firebase `apiKey`, `authDomain`, `projectId`, `appId` এবং Apps Script `hubUrl` বসান।
- `firebase.json`-এর `hosting.site` নিজের Hosting Site ID করুন।
- `Firebase-Deploy.bat`-এর deploy command-এ `--project`-এর পর নিজের Firebase Project ID দিন।
- Android build-এর জন্য GitHub Actions Variables-এ `APP_URL` হিসেবে নিজের Hosting URL দিন।

Service Account JSON/private key কখনো GitHub-এ commit করবেন না। Hub setup-এর সময় এটি Apps Script Script Properties-এ সংরক্ষিত হয়।

এই guide মূল README, SETUP-BN.md এবং source config/workflow files দেখে তৈরি। Google/Firebase dashboard পরিবর্তিত হতে পারে; deploy করার আগে latest source ও console settings যাচাই করুন।
