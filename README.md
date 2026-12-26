# ClinicFlow

**Your clinic. One system. Complete control.**

ClinicFlow is a clinic management system: a marketing site, accounts for clinics and their staff, and a portal for running a clinic day to day, with patients, doctors, appointments, a calendar, leads, finances, staff, reports and settings.

> **Before you use it with real patients:** put it online over HTTPS, set up automatic backups, write real Terms and Privacy pages, and check the health-data rules where you operate. Instagram isn't connected yet.

![ClinicFlow landing page](docs/screenshots/landing-hero.jpg)

## What's inside

| Area | What it does |
| --- | --- |
| **Marketing site** (`/`) | Animated splash, immersive masked-image sections, product modules, Instagram-to-CRM and finance previews. |
| **Accounts** (`/login`, `/signup`, `/join`) | Email and password. A clinic signs up, then its admin gives each staff member a one-time login link. |
| **Dashboard** | Today's schedule, revenue and appointment charts, doctor availability, recent patients and leads, "needs attention" list, quick actions. |
| **Patients** | Searchable, sortable, paginated CRM; profiles with appointments, medical records (entered by staff), payments and notes. |
| **Doctors** | Cards and profiles with per-day schedules, breaks, fees, assigned patients and revenue. |
| **Appointments & Calendar** | Six-step booking with real availability and double-booking prevention; month, week and day views; agenda list on phones. |
| **Instagram Leads, Lead Inbox, Integration** | Lead pipeline, conversations entered by staff, lead → patient conversion with duplicate checks, and the Zernio setup page (always **Not Connected**). |
| **Finance** | Overview, payments (transactions and open balances) and expenses with consistent revenue, expense and net-income maths. |
| **Staff, Reports, Settings, Onboarding** | Team, logins and enforced roles, derived reports, clinic settings, resumable onboarding. |

### Screenshots

| | |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.jpg) <br> **Dashboard** | ![Calendar](docs/screenshots/calendar-week.jpg) <br> **Week calendar** |
| ![Patients](docs/screenshots/patients.jpg) <br> **Patient CRM** | ![Finance](docs/screenshots/finance.jpg) <br> **Financial overview** |
| ![Appointment detail](docs/screenshots/appointment-detail.jpg) <br> **Appointment detail** | ![Lead inbox](docs/screenshots/lead-inbox.jpg) <br> **Lead inbox (sample data)** |
| ![Signup](docs/screenshots/signup.jpg) <br> **Signup** | ![Onboarding](docs/screenshots/onboarding.jpg) <br> **Onboarding** |

<p>
  <img src="docs/screenshots/dashboard-mobile.jpg" alt="Dashboard on mobile" width="240">
  <img src="docs/screenshots/calendar-mobile.jpg" alt="Calendar agenda on mobile" width="240">
  <img src="docs/screenshots/login-mobile.jpg" alt="Login on mobile" width="240">
</p>

## Getting started

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5178> and choose **Get Started** to create a clinic. Data is saved in `data/clinicflow.db`.

To look around with fictional data and one login for each role, run this and use the logins it prints:

```bash
npm run sample-clinic
```

The login and signup pages also have **Explore the demo**, on the live site too. It opens the portal with fictional data, needs no account, and keeps any changes in the visitor's own browser. It never reads or changes real clinic data.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Website and server together, reloading as you edit |
| `npm test` | Server tests |
| `npm run build` then `npm start` | The production version, on <http://localhost:8787> |
| `npm run reset-password -- someone@example.com` | Prints a temporary password. Use it if a clinic's only admin is locked out |
| `npm run backup` | Copies the database into `data/backups` while the server runs |

Putting it online is covered in [docs/DEPLOY.md](docs/DEPLOY.md).

## Accounts and roles

- Signing up creates a clinic and makes that person its **Clinic Admin**.
- To add someone, create them on the Staff page, open their profile and select **Create login link**. Send them the link yourself: ClinicFlow sends no email. It works once and lasts 7 days. The same button resets a forgotten password.
- Deactivating someone signs them out immediately.
- A doctor's login is matched to the doctor profile with the **same email**.

The server enforces these on every request:

| Role | Can use |
| --- | --- |
| Clinic Admin | Everything |
| Manager | Patients, doctors, appointments, leads, staff, financial overview and reports. No medical visit records or clinic settings, and can't create admins or logins |
| Receptionist | Patients, doctors, appointments, leads and recording payments. No visit records or expenses |
| Doctor | Their own appointments and patients, including visit records. No payments, expenses or leads |
| Finance Staff | Payments, expenses and reports. Patient names and contact details only, no health information |

The rules are in `src/services/clinic/permissions.ts` and `server/access.ts`.

## How it works

- The server (`server/`) uses Hono and one SQLite file. Each clinic's data is separate.
- Rules such as double-booking checks and payment limits live in `src/services/clinic/`. The browser uses them to guide people, and the server runs the **same code** again on every change, one change at a time, so two people can't book the same slot.
- Screens fetch other people's changes every 15 seconds and whenever the window gets focus.
- Passwords are hashed with scrypt. Sessions are HttpOnly cookies that end after 12 hours without use, or after 7 days. Repeated wrong passwords are blocked for 15 minutes. Requests from other websites are refused.
- Every sign-in and change is written to an `audit` table (who, what, when). There is no screen for it yet.
- Money rules: *revenue* is recorded payments. A *charge* exists once an appointment is **Completed**. *Outstanding* is charges minus payments for each appointment, and advance payments never offset other visits.

## Adding Instagram login

This is prepared but switched off. The button is built and stays hidden until the server reports `instagram: true`, and each user row has an empty `instagram_id` column. The sign-in exchange itself is **not written**, because it can't be tested without a Meta app.

You need a Meta app with Instagram login, plus App Review and Business Verification to serve clinics you don't own. Only professional (business or creator) Instagram accounts can sign in this way.

Then, on the server:

1. Add `GET /api/instagram/start`, which creates a single-use `state` value and redirects to Meta.
2. Add the callback route, which checks `state`, exchanges the code using the app secret, and signs in the user whose `instagram_id` matches.
3. Let signed-in users link their Instagram account in Settings, which fills in `instagram_id`.
4. Return `instagram: true` from `/api/session`.

Keep the app secret and access tokens on the server. Never put them in a `VITE_` variable, because those are public. Reading messages (Zernio) is a separate step from login.

## Tech stack

React 19, Vite 6, strict TypeScript and Tailwind CSS 4 in the browser. Hono and better-sqlite3 on the server. There are no UI, icon, chart or router libraries.

## Project structure

```
src/
  App.tsx                    Marketing site
  Root.tsx, router.tsx       Page addresses
  pages/, components/auth/   Login, signup, login links, legal pages
  services/clinic/           Clinic rules shared by browser and server, plus sample data
  services/api.ts            Requests to the server
  app/                       Portal: layout, shared UI, forms, drawers, pages
server/
  app.ts                     Accounts, sessions and the API
  access.ts                  Who sees and changes what
  schemas.ts                 Checks on everything the browser sends
  store.ts                   All database code
  main.ts                    Starts the server, and the command-line tools
tests/                       Server tests
```

## Origin and attribution

This project is based on [Talhaahmd/ClinicManagement](https://github.com/Talhaahmd/ClinicManagement) at commit `6a4e7f6`, and most of the source is that project's code. The reference repository has no licence file, so get its author's permission before you publish, distribute or sell this. The images in `docs/screenshots/` also come from it.

### What differs from the reference

Added because the specification asks for it:

- A real server, database, email login and enforced staff roles. The reference is a browser-only demo.
- Development server uses port 5178.
- Payments: date filter and a Clear filters button.
- Doctor cards: qualifications, experience and a Book button.
- Appointment drawer: explains why actions are disabled.
- Marketing footer: Terms and Privacy links.

Fixed:

- Production builds showed a blank page when a portal or onboarding address was opened directly. They now show the login page, or the page itself if you're signed in.
- Production builds dropped the blur behind the see-through panels on the landing page. It now works, and is stronger.
- A cancelled or no-show appointment could be moved to any time, such as a doctor's break, and then reopened. Moves are now always validated, and reopening respects the buffer.
- With browser storage blocked, the portal could crash. It now opens and says that changes can't be saved.
- With damaged saved data, opening an inbox conversation could crash the page.
- Fractional durations, buffers and booking windows are refused in settings and booking.
- At 320px the header's Demo badge is hidden so the patient search has room.

Test results are in [TESTING.md](TESTING.md).

## Known limitations

- Instagram and Zernio aren't connected, and no email, SMS or Instagram message is ever sent.
- Email addresses aren't verified when someone signs up. Set `ALLOW_SIGNUP=false` once your clinics exist if you don't want strangers creating accounts.
- There is no two-step login, and no screen for the audit log.
- Each browser loads its whole clinic at once. That suits a clinic with thousands of records, not hundreds of thousands.
- The database file isn't encrypted by ClinicFlow. Use disk encryption on the server.
- Terms of Service and Privacy Policy pages are placeholders and need real text.
- Photos and fonts load from Unsplash and Google. Check the photo licences before commercial use.
