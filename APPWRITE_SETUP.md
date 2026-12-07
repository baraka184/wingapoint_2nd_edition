# WingaPoint — Appwrite setup

Do these in order.

## 1. Config (done)
`js/config.js` already has the endpoint and Project ID. Only change it if you move to another project.

## 2. Web platform
Console → **Apps** → add a **Web** platform. Hostname = the domain where the site is served (e.g. `wingapoint.appwrite.network`). Without it the browser blocks every request.

## 3. Auth
Console → **Auth → Settings**: make sure **Email/Password** is on.

## 4. Create the database (one command)
The script creates the database `wingapoint`, 21 tables, all columns and indexes, and the 8 categories.

1. Console → **Overview → API keys → Create API key**. Name: `setup`. Expiry: 1 day. Scopes: every scope under **Databases** (databases, tables, columns, indexes, rows; read and write).
2. Open a terminal in the project's `scripts` folder and run (Windows PowerShell):
```
npm install
$env:APPWRITE_API_KEY="PASTE_THE_KEY_HERE"
node setup-schema.mjs
```
3. When it prints `Done`, **delete the API key** in the Console.

You can run it again safely. Existing tables and columns are skipped.

## 5. Storage (3 buckets, the Free plan maximum)
Console → **Storage → Create bucket**, with exactly these IDs:

| Bucket ID | Who can read | Notes |
|---|---|---|
| `selfies` | nobody by default; turn **File security ON** | max 5 MB, images only |
| `documents` | nobody by default; turn **File security ON** | max 10 MB, images and PDF |
| `images` | **Any** | product, shop, logo and banner pictures |

No one gets create/update/delete permission on any bucket. Uploads go through a Function.

## 6. Function: on-user-create
1. Functions → Create function → connect the repo (or upload the folder). Root directory `functions/on-user-create`, entrypoint `src/main.js`, runtime Node.js (latest).
2. **Events:** `users.*.create`
3. **Scopes:** `databases.read`, `databases.write`, `tables.read`, `tables.write`, `rows.read`, `rows.write`, `users.write`
4. **Execute access:** none.
5. Deploy.

## 7. Email
Appwrite sends verification and reset emails by default. For your Gmail: **Settings → SMTP**, host `smtp.gmail.com`, port 587, your Gmail address and a Google **app password**. Use Resend or Mailgun before real traffic.

## 8. Host the site
Sites → Create site → connect the GitHub repo, branch `main`, then:

| Setting | Value |
|---|---|
| Framework preset | **Other** (static) |
| Root directory | `./` (the folder that contains `index.html` and `package.json`) |
| Install command | leave empty |
| Build command | `npm run build` (or leave empty) |
| Output directory | `./` |

`package.json` at the top level only exists so the build step has something to run. The site itself has no build.

When the deploy finishes, copy the site's domain (for example `wingapoint.appwrite.network`) and add it as the Web platform (step 2). Until you do, every request from the live site is blocked.

### If the build fails with `Could not read package.json`
The repo root does not contain `package.json`. Either your files are one folder too deep (set Root directory to that folder) or the file was not pushed. Check the first page of the repo on GitHub.

## 9. Make yourself superadmin
Sign up on the site first. Then Console → **Auth → Users →** your user → **Labels** → add `superadmin`. Labels `admin` and `superadmin` let a user read the verification tables.

## How the database is protected
- **Nobody writes from the browser.** Every table has no create/update/delete permission. All writes go through Functions with an API key.
- **Visibility is row permissions.** A shop or product becomes public only when a Function adds `read(any)` to its row (on approval). Until then only the owner and admins can see it.
- **Sensitive data is in separate tables**, because Appwrite can't hide single columns: NIN, documents and verification status are in `shop_private`, `drivers`, `winga_profiles`; the delivery OTP is in `order_secrets` (buyer only, never the driver or shop).
- Money is whole TZS (integer). IDs are strings. Files are Storage file IDs.

## Free plan limits that shape the design
1 database, 3 buckets, 5 functions, 3 platforms per project. Plan: `on-user-create` + `wp-api` (registration, products, cart, checkout, orders, admin actions) + one scheduled job. That leaves room to spare.

## Old data
The SQL dump holds real emails, NIN numbers and password hashes. It is **not** imported. Start clean with new test accounts.

## Rules
- No API keys in frontend code or in Git. Only the Project ID is public.
- Money, stock, roles and trust score change only inside Functions.
