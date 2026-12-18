# KhoonKiAwaz: A Campus Blood Donor Network

KhoonKiAwaz connects patients who urgently need blood with compatible, eligible and available donors from the university community. Donor phone numbers stay private until the donor agrees to share them.

CS313 Web Engineering, Fall 2026, NUST SEECS. Team: Zayna Qasim (lead, 501288), Hamna Shah (507662), Dua Fatima (510591).

**Stack (MERN):** MongoDB + Mongoose · Express · React 18 (Vite, React Router) · Node.js 20+ · deployed on Vercel.

## Features

| Area | What works |
|---|---|
| Accounts | Register with a university email, confirm by emailed link, log in, log out, reset password (FR-1 to FR-3) |
| Donor | Profile, availability switch, automatic eligibility (3 months men, 4 months women), 90-day reminder emails (FR-4 to FR-7) |
| Search | Anyone can search by patient blood group and area; results include every compatible group and never show phone numbers (FR-8, FR-9) |
| Requests | Three-step request form, admin approval before going public, automatic expiry at the deadline, "Mark fulfilled" (FR-10 to FR-12) |
| Contact | Approval emails every matching donor; "Contact donor" lets the donor accept (shares number) or decline; "I can donate" on the feed (FR-13, FR-14) |
| Admin | Approve, reject or remove requests, review reports, suspend users, post blood drives, success metrics, email outbox (FR-15, FR-16) |

## Folder structure

```
khoonkiawaz/
├── index.html            The single HTML page React mounts into
├── src/                  React front end
│   ├── main.jsx          Entry point (router + providers)
│   ├── App.jsx           Routes, login guard, error boundary, 404
│   ├── api.js            fetch wrapper used for every API call
│   ├── context.jsx       Logged-in user and toast messages (React Context)
│   ├── styles.css        All styles (from the Assignment 2 design)
│   ├── components/       Layout (header/nav/footer), Finder, small UI pieces
│   └── pages/            One file per page: Home, Search, Feed, Drives, About,
│                         Login, Register, Verify, Password, Donor, Requester, Admin
├── shared/blood.js       Compatibility, eligibility and validation rules used by BOTH sides
├── server/               Express API
│   ├── app.js            Middleware chain and the central error handler
│   ├── config.js         Settings from environment variables
│   ├── db.js             MongoDB connection (cached for serverless)
│   ├── models.js         Mongoose schemas: users, bloodrequests, contactrequests, events, activities, outboxes
│   ├── auth.js           JWT cookie, requireLogin, requireAdmin
│   ├── http.js           HttpError, input readers, helpers
│   ├── matching.js       Donor search and eligibility queries
│   ├── mail.js           Email (Nodemailer or the outbox)
│   ├── reminders.js      Daily 90-day availability job (FR-7)
│   ├── local.js          Local server (port 3001)
│   └── routes/           auth, public, requests, contacts, donor, admin, cron
├── api/index.js          Vercel serverless entry: exports the Express app
├── scripts/              seed.js (demo data), reminders.js (run the job by hand)
├── tests/api.test.js     45 end-to-end API tests (node:test)
├── public/               Fonts and logo, served as-is
├── vercel.json           Vercel build, rewrites, cron job and security headers
└── .env.example          Copy to .env (git-ignored)
```

## Run it locally

You need **Node.js 20.6 or newer** and a **MongoDB** database: either MongoDB Community Server on your laptop, or a free MongoDB Atlas cluster (see the deployment section for creating one).

```bash
git clone <repository-url> khoonkiawaz
cd khoonkiawaz
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
```

Open `.env` and set `MONGODB_URI` (local: `mongodb://127.0.0.1:27017/khoonkiawaz`, or your Atlas string) and a long random `JWT_SECRET`. Then:

```bash
npm run seed     # fills the database with demo data (deletes old data first)
npm run dev      # API on http://localhost:3001, site on http://localhost:5173
```

Open **http://localhost:5173**.

### Demo accounts

Every sample account uses the password **`Donate@123`**.

| Role | Email | Good for showing |
|---|---|---|
| Admin | `admin@nust.edu.pk` | Pending requests, reports, users, events, email outbox |
| Donor | `ayesha.khan@seecs.edu.pk` | Profile, availability, 2 waiting contact requests |
| Requester | `zara.ahmed@seecs.edu.pk` | Own requests, donor offers, accepted/pending/declined contacts |
| Donor (not eligible) | `omar.latif@seecs.edu.pk` | Donated 1 month ago, so hidden from search |
| Suspended | `test.user@nust.edu.pk` | Login is refused |

Sample dates are relative to the moment you run `npm run seed`, so run it again before a demo.

### Email

With `MAIL_DRIVER=outbox` (the default) no email is sent: every email is saved in MongoDB and shown in **Admin panel → Email Outbox**, and the register and forgot-password pages show the link directly. To send real email set `MAIL_DRIVER=smtp` and fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (for example Brevo: `smtp-relay.brevo.com`, 587; or Gmail: `smtp.gmail.com`, 587, with an app password).

### Tests

```bash
npm run seed          # fresh data (the tests change it)
npm run dev:api       # leave running
npm test              # in a second terminal: 45 tests, one or more per SRS requirement
```

## Deploy on Vercel

The whole project deploys as one Vercel project: Vite builds the React site into static files, and `api/index.js` becomes a serverless function that runs the Express app for every `/api/...` request (`vercel.json` sets this up).

### 1. Create a free MongoDB Atlas database

1. Sign up at **mongodb.com/cloud/atlas** and create a free **M0** cluster.
2. **Database Access → Add New Database User**: choose a username and a password with letters and numbers only (symbols need URL-encoding in the connection string).
3. **Network Access → Add IP Address → Allow access from anywhere** (`0.0.0.0/0`). Vercel's servers have changing IP addresses, so this is needed.
4. **Connect → Drivers** and copy the connection string. Put your password in it and add the database name before the `?`:
   `mongodb+srv://kka:PASSWORD@cluster0.xxxxx.mongodb.net/khoonkiawaz?retryWrites=true&w=majority`
5. Fill the cloud database with demo data from your laptop: put that string in your local `.env` as `MONGODB_URI` and run `npm run seed`.

### 2. Import the project into Vercel

1. Push the code to GitHub.
2. Sign in at **vercel.com** with GitHub → **Add New… → Project** → **Import** the repository.
3. Vercel detects **Vite**. Leave the build command (`npm run build`) and output directory (`dist`) as they are.
4. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | your Atlas connection string |
   | `JWT_SECRET` | a long random string (different from your local one) |
   | `APP_URL` | `https://<your-project>.vercel.app` (update it after the first deploy if needed) |
   | `ALLOWED_EMAIL_DOMAINS` | `nust.edu.pk,seecs.edu.pk` |
   | `MAIL_DRIVER` | `outbox` for the demo, or `smtp` plus the `SMTP_*` variables |
   | `CRON_SECRET` | another long random string |

5. Click **Deploy**. After about a minute you get a live link.

### 3. Check it

- Open `https://<your-project>.vercel.app/api/health`. It should show `{"ok":true,"database":true}`.
- Log in with a demo account.
- The daily reminder job appears under **Settings → Cron Jobs**. Vercel calls `/api/cron/reminders` every day at 04:00 UTC with your `CRON_SECRET`.

Every later `git push` to `main` redeploys automatically. Pushing another branch creates a preview link instead.

### If something goes wrong on Vercel

| You see | Cause | Fix |
|---|---|---|
| `Server is not configured. Missing: MONGODB_URI` | An environment variable is missing | Add it in Settings → Environment Variables, then **Redeploy** |
| `The database is not reachable right now` (503) | Atlas blocks Vercel, or the connection string is wrong | Allow `0.0.0.0/0` in Atlas Network Access; check the password and database name |
| Login works locally but not on Vercel | `APP_URL` or cookies | Use the `https://` address; the cookie is `Secure` on Vercel |
| A page refreshes to a 404 | Rewrites missing | Make sure `vercel.json` is in the project root |

## API reference

Every response is JSON. Errors always look like `{ "error": "message", "fields": { "field": "message" } }`.

| Method | Endpoint | Who | Success | Main errors |
|---|---|---|---|---|
| POST | `/api/auth/register` | anyone | 201 | 409 email taken, 422 invalid fields |
| POST | `/api/auth/verify` | anyone | 200 | 404 invalid or used link |
| POST | `/api/auth/login` | anyone | 200 + cookie | 401 wrong password, 403 pending/suspended, 429 locked |
| POST | `/api/auth/logout` | anyone | 204 | |
| GET | `/api/auth/me` | anyone | 200 | |
| POST | `/api/auth/forgot`, `/api/auth/reset` | anyone | 200 | 404 expired link, 422 weak password |
| GET | `/api/home`, `/api/events` | anyone | 200 | |
| GET | `/api/donors?group=O-&area=G-13` | anyone | 200 | 400 unknown group |
| GET | `/api/requests?group=B+` | anyone | 200 | |
| POST | `/api/requests` | member | 201 | 401, 422 |
| GET | `/api/requests/mine` | member | 200 | 401 |
| PATCH | `/api/requests/:id` `{status:"fulfilled"}` | owner | 200 | 404 |
| POST | `/api/requests/:id/offers` | donor | 201 | 409 already offered, 422 incompatible or not eligible |
| POST | `/api/requests/:id/reports` | member | 201 | 409 already reported, 422 |
| PUT / DELETE | `/api/events/:id/attendance` | member | 200 | 404 |
| POST | `/api/contacts` `{donorId}` | member | 201 | 404, 409 already asked, 429 daily limit |
| GET | `/api/contacts/sent`, `/api/contacts/received` | member | 200 | 401 |
| PATCH | `/api/contacts/:id` `{status}` | the donor | 200 | 404 already answered |
| GET / PUT | `/api/donor` | member | 200 | 422 |
| POST | `/api/donor/join`, `/api/donor/confirm` | member | 200 | |
| PATCH | `/api/donor/availability` `{available}` | donor | 200 | 422 |
| GET | `/api/admin/stats`, `/requests`, `/reports`, `/users`, `/outbox` | admin | 200 | 401 guest, 403 member |
| PATCH | `/api/admin/requests/:id`, `/reports/:id`, `/users/:id` | admin | 200 | 404, 422 |
| POST / DELETE | `/api/admin/events`, `/api/admin/events/:id` | admin | 201 / 204 | 404, 422 |
| GET | `/api/cron/reminders` | Vercel Cron | 200 | 401 without secret |
| any | unknown `/api/...` | | | 404 |
| any change | without the `X-Requested-With` header | | | 403 (CSRF guard) |

## Security measures

| Threat | Measure | Where |
|---|---|---|
| Stolen password database | bcrypt hashes (cost 10); the hash is never sent to the browser (`select: false`) | `routes/auth.js`, `models.js` |
| NoSQL injection (`{"$ne": null}`) | `str()` turns every non-string input into `''`; ids checked with `objectId()` | `http.js` |
| Cross-site scripting (XSS) | React escapes all text it renders; Content-Security-Policy blocks inline and outside scripts | React, `vercel.json`, `helmet` |
| Cross-site request forgery (CSRF) | SameSite cookie plus a required custom header on every change (403 without it) | `app.js`, `api.js` |
| Session theft | Login token in an HttpOnly, SameSite, Secure (on HTTPS) cookie; JavaScript cannot read it | `auth.js` |
| Password guessing | 5 failed logins per email in 15 minutes locks it (429) | `routes/auth.js` |
| Phone-number harvesting | Phone excluded from every query by default (`select: false`); shared only on consent; 10 contact requests a day (429) | `models.js`, `routes/contacts.js` |
| Unauthorised access | `requireLogin` (401) and `requireAdmin` (403) on the server; React also hides protected pages | `auth.js`, `App.jsx` |
| Leaked secrets | All secrets in environment variables; `.env` is git-ignored | `config.js`, `.gitignore` |
| Information leaks | Generic message for 500 errors in production; no `X-Powered-By` header | `app.js` |

## Where each course topic lives

| Topic | Files |
|---|---|
| Semantic HTML, accessibility, responsive CSS | `index.html`, `src/styles.css`, every page (labels, `aria-*`, skip link) |
| React components, props, state, effects | `src/components/ui.jsx`, `src/pages/*.jsx` (`useState`, `useEffect`, `useCallback`) |
| React Context, routing, protected routes | `src/context.jsx`, `src/App.jsx` (`RequireAuth`, `ErrorBoundary`) |
| Forms and client-side validation | `Register.jsx`, `Requester.jsx` (3-step form), `Donor.jsx` |
| fetch, async/await, JSON | `src/api.js` |
| REST design, HTTP methods and status codes | `server/routes/*.js`, API table above |
| Express middleware, routing, error handling | `server/app.js`, `server/http.js` |
| MongoDB schemas, validation, indexes, embedded documents | `server/models.js` |
| Queries, updates, `$in`, `$or`, `$addToSet`, `$pull`, aggregation, `populate` | `server/matching.js`, `routes/*.js` |
| Authentication: bcrypt, JWT, cookies, roles | `server/auth.js`, `routes/auth.js` |
| Environment configuration | `server/config.js`, `.env.example` |
| Email, scheduled jobs | `server/mail.js`, `server/reminders.js`, `vercel.json` crons |
| Testing | `tests/api.test.js` |
| Deployment, serverless | `api/index.js`, `vercel.json`, `server/db.js` (cached connection) |

## Changing the code to see what happens

Each rule lives in one place, so changing it changes the behaviour everywhere, and a failure shows a clear message.

| Change | What you will see |
|---|---|
| `DAILY_CONTACT_LIMIT = 2` in `shared/blood.js` | The 3rd "Contact donor" shows the daily-limit message (HTTP 429) |
| Edit a row of `COMPAT` in `shared/blood.js` | Search results, the About table and donor emails all follow the new rule |
| `waitMonths` returns 1 | Omar (donated 1 month ago) appears in O− search |
| Remove the `X-Requested-With` line in `src/api.js` | Every save fails with "Request blocked … (CSRF protection)" (403) |
| Remove `requireAdmin` from `server/routes/admin.js` | Members can open admin data; the NFR-8 test fails |
| Add `phone: d.donor.phone` to the donor list in `server/routes/public.js` (and `donor.phone` to the fields in `matching.js`) | Phone numbers appear in search results; the FR-9 test fails |
| Stop MongoDB or break `MONGODB_URI` | Pages show "The database is not reachable right now" (503) instead of crashing |
| Delete `JWT_SECRET` from `.env` | `npm run dev:api` stops with "Missing settings in .env: JWT_SECRET" |
| Throw an error inside a page component | The error boundary shows "Something went wrong" with a Reload button |
| Change a Mongoose `enum` or `min`/`max` | Saving invalid data returns 422 with the field's message |

Run `npm test` after any change to see which requirements still pass.

**Live site:** https://khoonkiawaz-mern.vercel.app (demo accounts and password under [Demo accounts](#demo-accounts)) · **Repository:** https://github.com/zaynaqasim/khoonkiawaz-mern

## Git workflow

- `main` always holds working code. Each member works on a feature branch and merges through a pull request reviewed by another member.
- Never commit `.env`, `node_modules/` or `dist/` (all in `.gitignore`).

## Credits

Fonts: Lora, Inter and Poppins, under the SIL Open Font License 1.1, subset to WOFF2. Libraries: Express, Mongoose, React, React Router, Vite, bcryptjs, jsonwebtoken, helmet, cookie-parser, Nodemailer, concurrently (all MIT or similar open-source licences). Blood-group compatibility follows standard red-cell transfusion rules.
