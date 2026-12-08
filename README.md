# Pawikan Watch – Prototype Setup Guide (step by step)

Offline-first marine turtle incident reporting with expert-weighted prioritization (PIPS using AHP) for Catanduanes.
It is a static website (no build step) plus a Supabase database. You publish it free on GitHub Pages.

This guide assumes **Windows 10/11** and no prior experience. Mac/Linux notes are given where commands differ.

## What is in this folder
| File | What it is |
|---|---|
| `index.html` | The whole app: Report page, coordinator dashboard, weights (AHP), evaluation |
| `logic.js` | The scoring math: PIPS, AHP, duplicate detection, SMS parser, evaluation metrics |
| `config.js` | **You edit this**: your Supabase URL and key |
| `sw.js` | Service worker: lets the app open with no internet |
| `.nojekyll` | Tells GitHub Pages to serve files as they are |
| `supabase/schema.sql` | Creates the database tables and security rules |
| `supabase/functions/sms-webhook/index.ts` | Optional: receives real inbound SMS |

## What this prototype is and is not
- The reporter side is a **web app (PWA)** you install from Chrome, not the Flutter app in the concept note.
- Weights, level scores, tier cut-offs and the "critical animal ranks at least High" rule are **placeholders**. Replace them with the expert panel's results.
- The 12 seeded test scenarios are **illustrative**. Never report results from them.
- Inbound SMS needs a gateway that supports it (confirm Semaphore or PhilSMS). The SMS box in the app only simulates it.
- Unsent reports are saved in the phone's **IndexedDB** database and the app asks the browser to keep it. While offline nothing can reach Supabase, so a report is fully safe only after it syncs. Clearing site data or uninstalling before that deletes it.

---
## PART 0 – Get the files and open a command window

**0.1 Extract the zip.** Find `pawikan-watch.zip` (usually in Downloads). Right-click → **Extract All…** → **Extract**. You now have a normal folder `pawikan-watch` containing `index.html`, etc. Move it somewhere simple, e.g. `C:\Projects\pawikan-watch`. (Do **not** work from inside the zip.)

**0.2 Open Command Prompt (cmd) inside that folder.** Open the folder in File Explorer. Click the **address bar** at the top (where the path is), type `cmd`, press **Enter**. A black window opens already pointed at the folder. You should see a line like:
```
C:\Projects\pawikan-watch>
```
Check you are in the right place by typing `dir` and pressing Enter. You should see `index.html`, `logic.js`, `README.md`, etc.
(Alternative: Start → type `cmd` → Enter, then `cd C:\Projects\pawikan-watch`. If you see "The system cannot find the path", you typed the folder path wrongly. Mac: Terminal → `cd ~/Projects/pawikan-watch`.)

**0.3 Install the tools you need** (one time):
1. **Git**: https://git-scm.com/download/win → run the installer, keep the defaults (Next… Next… Install).
2. **Python 3**: https://www.python.org/downloads/ → run the installer and **tick "Add python.exe to PATH"** on the first screen, then Install Now. (Python is only used to run a tiny local web server for testing.)
3. *(Optional but handy)* **VS Code** https://code.visualstudio.com/ for editing files. Notepad also works.

**0.4 Close and reopen cmd** (repeat 0.2) so it sees the new tools, then check:
```
git --version
python --version
```
Each should print a version number. If you get "'git' is not recognized" or "'python' is not recognized", the install did not finish or you did not reopen cmd. On Windows, if `python` opens the Microsoft Store instead, use `py --version` and `py -m http.server 8080` wherever this guide says `python`.

---
## PART 1 – Create the Supabase database (one time)

**1.1 Account and project.**
1. Go to https://supabase.com → **Start your project** → sign in (GitHub login is easiest).
2. **New project**. Choose your organization, then fill in: Name `pawikan-watch`; Database Password (click **Generate**, then **save it somewhere**); Region **Southeast Asia (Singapore)**.
3. Click **Create new project** and wait 1–2 minutes until the dashboard finishes setting up.

**1.2 Create the tables.**
1. On your computer, open `supabase\schema.sql` in Notepad (right-click → Open with → Notepad). Press **Ctrl+A**, then **Ctrl+C**.
2. In Supabase, left menu → **SQL Editor** → **New query** (or "+").
3. Click in the editor, press **Ctrl+V**, then click **Run** (bottom right). The result should say **Success. No rows returned**.
4. Check: left menu → **Table Editor**. You should see two tables: `reports` and `settings`. If you see an error instead, make sure you copied the **entire** file and did not run it twice with edits in between (running it again is safe).

**1.3 Lock down sign-ups.** Left menu → **Authentication** → (under Configuration) **Sign In / Providers** (labelled **Providers** in older versions) → **Email** → turn **OFF** "Allow new users to sign up" → **Save**. This means only people you create can log in as coordinators.

**1.4 Create a coordinator account.** **Authentication** → **Users** → **Add user** → **Create new user**. Enter an email and a password, tick **Auto Confirm User**, click **Create user**. You will use these to log into the Dashboard. Create one per coordinator (DENR-PENRO, LGU).

**1.5 Copy your keys.** Left menu → **Project Settings** (gear icon) → **API** (newer dashboards: **API Keys**, with the URL under **Data API**).
- **Project URL**: looks like `https://abcdefghijklmnop.supabase.co`
- **anon public** key (called **anon** / "public" / "publishable"): a long string. 
Do **not** use or share the **service_role** / "secret" key anywhere except Part 5 secrets. Never put it in a file in this folder.

**1.6 Put the keys in `config.js`.** Open `config.js` in Notepad. Replace the two placeholder values, keeping the quotes:
```js
window.CFG = { SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co', SUPABASE_ANON_KEY: 'eyJhbGciOi...your long key...' };
```
Save the file (Ctrl+S). The anon key is meant to be public; security comes from the rules in `schema.sql`.

---
## PART 2 – Run and test it on your own computer

In cmd (inside the project folder, see 0.2):
```
python -m http.server 8080
```
You should see `Serving HTTP on :: port 8080`. Leave this window open. Open **Chrome** and go to **http://localhost:8080**.
(Use `localhost`, not by double-clicking `index.html`: GPS, the service worker and offline mode do not work from a `file://` address.)

**Test checklist**
1. A yellow "Setup needed" message means `config.js` still has placeholders: fix and refresh (Ctrl+F5).
2. **Report** page: choose values, type a note, click **Save & send report**. The top bar should show `● online · 0 pending`.
3. In Supabase → **Table Editor** → `reports`: your row is there.
4. Click **Coordinator**, sign in with the account from 1.4. The **Dashboard** lists your report with a tier badge and PIPS score; click the score to see its breakdown.
5. Test offline: in Chrome press **F12** → **Network** tab → change "No throttling" to **Offline**. Submit another report. The bar shows `○ offline · 1 pending`. Set it back to **No throttling**; within ~20 seconds it syncs and shows `0 pending`. Check that it appears **once** in Supabase.

To stop the server: click the cmd window and press **Ctrl+C**.

---
## PART 3 – Push to GitHub and publish online

**3.1 GitHub account and empty repo.**
1. Sign up/in at https://github.com.
2. Click **+** (top right) → **New repository**. Name: `pawikan-watch`. Choose **Public** (required for free GitHub Pages on a free account). **Do not** tick "Add a README", `.gitignore` or license. Click **Create repository**.
3. Leave the page open; it shows your repo address: `https://github.com/YOUR-USERNAME/pawikan-watch.git`.

**3.2 Tell Git who you are (one time).** In cmd:
```
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```
Use the email of your GitHub account.

**3.3 Push the project.** In cmd, inside the project folder, run these one at a time (replace YOUR-USERNAME):
```
git init
git add .
git commit -m "Pawikan Watch prototype"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/pawikan-watch.git
git push -u origin main
```
- The first `git push` opens a **browser window to sign in to GitHub** (Git Credential Manager). Approve it.
- If it asks for a password in the terminal, GitHub no longer accepts your account password: create a **Personal access token** (GitHub → profile photo → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → Generate, tick `repo`) and paste the token as the password.
- Success looks like `Branch 'main' set up to track 'origin/main'`. Refresh the GitHub repo page: your files are there.

**3.4 Turn on GitHub Pages.** Repo → **Settings** → **Pages** (left menu) → under *Build and deployment* set **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)** → **Save**. Wait about 1–2 minutes and refresh the page. A banner shows **Your site is live at** `https://YOUR-USERNAME.github.io/pawikan-watch/`.

**3.5 Tell Supabase your live address.** Supabase → **Authentication** → **URL Configuration** → set **Site URL** to `https://YOUR-USERNAME.github.io/pawikan-watch/` → **Save**.

**3.6 Check the live site.** Open the address in Chrome, submit a report, log in as coordinator, confirm it appears.

**3.7 Updating later.** After editing any file:
```
git add .
git commit -m "describe your change"
git push
```
Pages redeploys in ~1 minute. If you still see the old version, press **Ctrl+Shift+R** (the service worker caches files), or Chrome **F12** → **Application** → **Service Workers** → **Unregister**, then reload.

---
## PART 4 – Install and use it on another device

**Any phone/laptop (nothing to install):** open `https://YOUR-USERNAME.github.io/pawikan-watch/`.

**Android phone (reporters, Pawikan Guardians, Bantay Dagat):**
1. Open the link in **Chrome**. Wait for the page to load fully **once while online** (this stores the app for offline use).
2. Chrome menu (⋮) → **Add to Home screen** / **Install app** → confirm. An icon appears on the home screen. (Installing also makes the browser far less likely to clear stored reports.)
3. Open the app, tap **📍 Use my GPS**, and **Allow** location when asked.
4. Test offline: turn on Airplane mode, submit a report (pending count rises), turn Airplane mode off. It sends automatically.

**iPhone:** open in Safari → Share → **Add to Home Screen**. (iOS may clear offline data after a period of non-use; Android is the project's target.)

**Coordinator laptop:** open the same link → **Coordinator** → sign in. Tabs: **Dashboard** (ranked queue, map, assign, status, override, duplicates), **Weights** (AHP), **Evaluation**.

**Developer copy on another computer:**
```
git clone https://github.com/YOUR-USERNAME/pawikan-watch.git
cd pawikan-watch
python -m http.server 8080
```
then open http://localhost:8080 . `config.js` is already in the repo, so it points to the same Supabase project.

---
## PART 5 – (Optional) real inbound SMS

You need an SMS gateway that supports **inbound** messages and webhooks; confirm this with Semaphore/PhilSMS first.
1. Install **Node.js LTS** from https://nodejs.org, reopen cmd, then in the project folder:
```
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
```
(Project ref = the part of your URL before `.supabase.co`. `link` asks for your database password from 1.1.)
2. Set a secret key of your own choosing (long and random):
```
npx supabase secrets set SMS_KEY=put-a-long-random-string-here
npx supabase functions deploy sms-webhook --no-verify-jwt
```
3. In the gateway's inbound/webhook settings enter:
`https://YOUR-PROJECT-REF.supabase.co/functions/v1/sms-webhook?key=put-a-long-random-string-here`
4. Test without a gateway (cmd on Windows; the quotes matter):
```
curl -X POST "https://YOUR-PROJECT-REF.supabase.co/functions/v1/sms-webhook?key=YOUR_KEY" -H "Content-Type: application/json" -d "{\"message\":\"PW 4 2 1 2 13.58,124.23 net on flipper\",\"number\":\"+639170000000\"}"
```
It should answer `ok`, and the report shows on the Dashboard with source `sms`.
**SMS format:** `PW <type> <condition> <urgency> <threat> <lat,lng or -> <note>`.
Type: 1 sighting, 2 live stranding, 3 dead stranding, 4 entanglement/injury, 5 poaching. Condition: 0 unknown, 1 critical, 2 injured, 3 weak, 4 healthy, 5 dead. Urgency: 1 immediate, 2 hours, 3 routine. Threat: 1 ongoing, 2 exposure, 3 none. The gateway's JSON field names may differ from `message`/`number`; check its payload and adjust `index.ts`.

---
## PART 6 – Using the AHP weights and evaluation

1. **Weights** tab: one expert per line, six numbers each, in this order: type:condition, type:urgency, type:threat, condition:urgency, condition:threat, urgency:threat. Use 1–9; a number above 1 means the **first** criterion is more important; fractions like `1/3` are fine. Click **Compute weights** (CR must be **≤ 0.10**, otherwise revisit judgments with that expert), set α, T_max and the three tier cut-offs, then **Save settings**. The lines already there are examples only.
2. Add scenarios: Supabase **Table Editor** → `reports` → **Insert row** (or **Import data from CSV**) with `record_label` = `historical` or `simulated`, `expert_tier` (1 Low … 4 Critical), `wait_hours`. The **Add 12 illustrative scenarios** button is only for testing the screen.
3. **Evaluation** tab → **Run evaluation**. Tune on a development subset; report only on the reserved test subset.

**Exporting your data** (for the manuscript or the MAO/DENR): Supabase → **Table Editor** → `reports` → **Export** (top right) → **Export as CSV**. Remove reporter names and phone numbers first.

---
## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| `'git' is not recognized` / `'python' is not recognized` | Tool not installed, or cmd opened before installing. Reinstall (tick Add to PATH for Python) and open a **new** cmd. |
| `python` opens Microsoft Store | Use `py -m http.server 8080` |
| `Address already in use` on port 8080 | Use another port: `python -m http.server 8081` and open `localhost:8081` |
| Yellow "Setup needed" banner | `config.js` still has placeholders, or the file was not saved |
| Report stays "pending" | Wrong URL/key in `config.js`, or `schema.sql` was not run. Press **F12** → **Console** for the error. The report stays safe on the device until it sends. |
| `permission denied for table reports` | Run the GRANT lines at the bottom of `supabase/schema.sql` in the SQL Editor (newer Supabase projects do not grant table access automatically) |
| `new row violates row-level security policy` | Run the `reports_defaults` trigger at the bottom of `supabase/schema.sql` (it fills in status/source defaults before the security check), or confirm the schema was run |
| Login says "Invalid login credentials" | Create the user in Authentication → Users and tick **Auto Confirm User** |
| Dashboard empty | The **Records** filter is on *Field*; seeded scenarios are *Simulated* |
| `git push` rejected (`fetch first`) | You ticked README/licence when creating the repo. Run `git pull origin main --allow-unrelated-histories`, then `git push` |
| `remote origin already exists` | `git remote set-url origin https://github.com/YOUR-USERNAME/pawikan-watch.git` |
| GitHub Pages shows 404 | Wait 2 minutes; check Settings → Pages shows branch `main` / root; the file must be named `index.html` |
| Old version after pushing | Ctrl+Shift+R, or unregister the service worker (3.7) |
| GPS button does nothing | Needs HTTPS or localhost, and Location permission allowed in the browser |
| Test the math in cmd | `node -e "console.log(require('./logic.js').ahp('1/2 2 2 3 3 1'))"` |

## Security and privacy
- Row Level Security is on: the public can only **insert** plain field reports; only signed-in coordinators can read or change data. Keep sign-ups disabled.
- Never commit the `service_role` key or `SMS_KEY` to GitHub.
- Reports may hold names and phone numbers: handle them under the Data Privacy Act of 2012, collect only what is needed, and remove personal information before sharing data.
- The GitHub repo is public (for free Pages), but it contains only code and your public anon key, not any report data.
