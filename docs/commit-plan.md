# Commit plan for the new repository

Each member commits their own files from **their own GitHub account**, on their own branch, in a few small commits, and opens a pull request that another member reviews and approves before merging.

The site only runs once all three branches are merged, because `server/app.js` loads routes from every branch. Merge in this order: Zayna, then Hamna, then Dua.

**Before your first commit**, check git knows who you are (it must be the email on your GitHub account):

```powershell
git config --global user.name "Your Name"
git config --global user.email "your-github-email@example.com"
```

Below, `$src` is the folder where you unzipped the project. Run `git status` before every commit and check that only your files are listed.

---

## 1. Zayna (lead): repository, server core and API

Create an **empty** repository on GitHub named `khoonkiawaz-mern` (no README), add Hamna and Dua under **Settings → Collaborators**, then:

```powershell
$src = "C:\path\to\unzipped\khoonkiawaz"
mkdir khoonkiawaz-mern; cd khoonkiawaz-mern
git init -b main

Copy-Item "$src\package.json","$src\package-lock.json","$src\.gitignore","$src\.env.example","$src\README.md","$src\vercel.json" .
Copy-Item -Recurse "$src\shared" .
mkdir server
Copy-Item "$src\server\config.js","$src\server\db.js","$src\server\models.js","$src\server\http.js" server\
git add .
git commit -m "Set up project, config, MongoDB connection and schemas"
git remote add origin https://github.com/zaynaqasim/khoonkiawaz-mern.git
git push -u origin main

git checkout -b feature/api-core
Copy-Item "$src\server\auth.js" server\
mkdir server\routes
Copy-Item "$src\server\routes\auth.js" server\routes\
git add server/auth.js server/routes/auth.js
git commit -m "Add registration, email confirmation, login and password reset"

Copy-Item "$src\server\matching.js" server\
Copy-Item "$src\server\routes\public.js" server\routes\
git add server/matching.js server/routes/public.js
git commit -m "Add donor search with compatibility and eligibility rules"

Copy-Item "$src\server\routes\contacts.js" server\routes\
git add server/routes/contacts.js
git commit -m "Add consent-based contact requests with daily limit"

Copy-Item "$src\server\mail.js","$src\server\reminders.js" server\
Copy-Item "$src\server\routes\cron.js" server\routes\
Copy-Item -Recurse "$src\scripts" .
git add server/mail.js server/reminders.js server/routes/cron.js scripts
git commit -m "Add email outbox, donor notifications, reminders job and seed data"

Copy-Item "$src\server\app.js","$src\server\local.js" server\
Copy-Item -Recurse "$src\api" .
git add server/app.js server/local.js api
git commit -m "Add Express middleware chain, error handler and Vercel entry"
git push -u origin feature/api-core
```

Open the pull request on GitHub and ask Hamna or Dua to review it.

## 2. Hamna: React front end and the request form

```powershell
$src = "C:\path\to\unzipped\khoonkiawaz"
git clone https://github.com/zaynaqasim/khoonkiawaz-mern.git
cd khoonkiawaz-mern
git checkout -b feature/react-frontend

Copy-Item "$src\index.html","$src\vite.config.js" .
Copy-Item -Recurse "$src\public" .
mkdir src
Copy-Item "$src\src\styles.css","$src\src\main.jsx" src\
git add index.html vite.config.js public src
git commit -m "Add Vite setup, HTML shell, fonts and stylesheet"

Copy-Item "$src\src\api.js","$src\src\context.jsx","$src\src\App.jsx" src\
Copy-Item -Recurse "$src\src\components" src\
git add src
git commit -m "Add API helper, auth context, routing and shared components"

mkdir src\pages
Copy-Item "$src\src\pages\Home.jsx","$src\src\pages\Search.jsx","$src\src\pages\Feed.jsx","$src\src\pages\Drives.jsx","$src\src\pages\About.jsx" src\pages\
git add src/pages
git commit -m "Add home, search, feed, drives and about pages"

Copy-Item "$src\src\pages\Login.jsx","$src\src\pages\Register.jsx","$src\src\pages\Verify.jsx","$src\src\pages\Password.jsx" src\pages\
git add src/pages
git commit -m "Add login, registration, confirmation and password pages"

Copy-Item "$src\src\pages\Requester.jsx" src\pages\
mkdir server\routes -Force
Copy-Item "$src\server\routes\requests.js" server\routes\
git add src/pages/Requester.jsx server/routes/requests.js
git commit -m "Add requester dashboard, 3-step request form and requests API"
git push -u origin feature/react-frontend
```

## 3. Dua: donor and admin dashboards, tests and docs

```powershell
$src = "C:\path\to\unzipped\khoonkiawaz"
git clone https://github.com/zaynaqasim/khoonkiawaz-mern.git
cd khoonkiawaz-mern
git checkout -b feature/admin-donor-tests

mkdir src\pages -Force; mkdir server\routes -Force
Copy-Item "$src\src\pages\Donor.jsx" src\pages\
Copy-Item "$src\server\routes\donor.js" server\routes\
git add src/pages/Donor.jsx server/routes/donor.js
git commit -m "Add donor dashboard: profile, availability and contact requests"

Copy-Item "$src\src\pages\Admin.jsx" src\pages\
Copy-Item "$src\server\routes\admin.js" server\routes\
git add src/pages/Admin.jsx server/routes/admin.js
git commit -m "Add admin panel: moderation, reports, users, events and outbox"

Copy-Item -Recurse "$src\tests" .
git add tests
git commit -m "Add end-to-end API tests for every SRS requirement"

Copy-Item -Recurse "$src\docs" .
git add docs
git commit -m "Add test table and commit plan"
git push -u origin feature/admin-donor-tests
```

---

## After all three are merged

```powershell
git checkout main
git pull
npm install
copy .env.example .env      # then fill in MONGODB_URI and JWT_SECRET
npm run seed
npm run dev
```

Open http://localhost:5173 and click through once. Then follow **Deploy on Vercel** in the README.
