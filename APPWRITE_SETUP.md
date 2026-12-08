# WingaPoint: Appwrite setup

Do these in order. `js/config.js` already holds your endpoint and Project ID.

## 1. Web platform
Console → **Apps** → add a **Web** platform. Hostname = the domain where the site is served (for example `wingapoint.appwrite.network`, or `localhost` while testing). Without it the browser blocks every request.

## 2. Auth
Console → **Auth → Settings**: turn on **Email/Password** and **Email OTP** (signup uses the 6-digit code, like the old system). Set the minimum password length to 8.

## 3. Database (one command)
The script creates the database `wingapoint`, 21 tables, all columns and indexes, and the 8 categories.

1. Console → **Overview → API keys → Create API key**. Name `setup`, expiry 1 day, scopes: every scope under **Databases**.
2. In a terminal, inside the `scripts` folder (Windows PowerShell):
```
npm install
$env:APPWRITE_API_KEY="PASTE_THE_KEY_HERE"
node setup-schema.mjs
```
3. When it prints `Done`, **delete the API key** in the Console.

Safe to run again: existing tables and columns are skipped.

## 4. Storage (3 buckets, the Free plan maximum)
Console → **Storage → Create bucket**, with exactly these IDs:

| Bucket ID | Read access | Notes |
|---|---|---|
| `images` | **Any** | product, shop, logo, banner pictures. The marketplace reads these. |
| `selfies` | none; **File security ON** | max 5 MB, images only |
| `documents` | none; **File security ON** | max 10 MB, images and PDF |

Nobody gets create/update/delete on any bucket. Uploads will go through a Function.

## 5. Function: on-user-create
1. Functions → Create function → connect the repo. Root directory `functions/on-user-create`, entrypoint `src/main.js`, runtime Node.js (latest).
2. **Events:** `users.*.create`
3. **Scopes:** `databases.read`, `databases.write`, `tables.read`, `tables.write`, `rows.read`, `rows.write`, `users.write`
4. **Execute access:** none.
5. Deploy.

It gives every new user the `buyer` role and a profile row. This is why nobody can promote themselves from the browser.

## 6. Email
Appwrite sends the OTP and reset emails with its default sender. For your Gmail: **Settings → SMTP**, host `smtp.gmail.com`, port 587, your Gmail address and a Google **app password**. Move to Resend or Mailgun before real traffic.

## 7. Host the site
Sites → Create site → connect the GitHub repo. Framework Other/static, no build command, output directory `./`. Add the site's hostname as the Web platform (step 1).

## 8. Make yourself superadmin
Sign up on the site first, then Console → **Auth → Users →** your user → **Labels** → add `superadmin`.

## 9. Test
1. Open `signup.html` on the hosted URL and create an account.
2. Check your email for the 6-digit code and enter it. You land on the dashboard with a BUYER badge.
3. If the badge or name is missing after a few seconds, check Functions → Executions for `on-user-create`.

## How data is protected
- **Nobody writes to the database from the browser.** Tables have no create/update/delete permission. Writes go through Functions with an API key.
- **Visibility is row permissions.** A shop or product becomes public only when a Function adds `read(any)` to its row (on approval).
- **Sensitive data lives in separate tables** (NIN, documents, verification status, delivery OTP), because Appwrite cannot hide single columns.
- Money is whole TZS (integer). IDs are strings. Files are Storage file IDs.

## Free plan limits that shape the design
1 database, 3 buckets, 5 functions, 3 platforms per project.

## Old data
The old SQL dump holds real emails, NIN numbers and password hashes. It is **not** imported. Start with fresh test accounts.

## Rules
- No API keys in frontend code or in Git. Only the Project ID is public.
- Money, stock, roles and trust score change only inside Functions.
