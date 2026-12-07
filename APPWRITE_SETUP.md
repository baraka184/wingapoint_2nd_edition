# WingaPoint — Appwrite setup

Do these in order. Total time: about 15 minutes.

## 1. Project and config
1. Create a project in the Appwrite Console.
2. Settings → copy the **API Endpoint** (it is regional on Cloud, e.g. `https://fra.cloud.appwrite.io/v1`) and the **Project ID**.
3. Paste both into `js/config.js`. That is the only file you edit to connect the app.

## 2. Web platform
Overview → Add platform → Web. Hostname = the domain where the site will be served (for example `wingapoint.appwrite.network` or your own domain). Without this, the browser blocks every request.

## 3. Auth
Auth → Settings: enable **Email/Password**. Leave "Session limit" at its default. Set a password minimum of 8.

## 4. Database
Create a database with ID `wingapoint`, then a collection with ID `profiles`.

| Attribute | Type | Size | Required | Notes |
|---|---|---|---|---|
| name | string | 128 | yes | |
| email | string | 255 | yes | |
| roles | string, **array** | 32 | yes | e.g. `["buyer"]` |
| status | string | 32 | yes | default `active` |

Collection settings:
- **Document security: ON**
- **Collection-level permissions: none** (leave empty). Access is granted per document by the Function.

## 5. Function: on-user-create
1. Functions → Create function → upload the `functions/on-user-create` folder (or connect it through Git).
2. Runtime: Node.js (latest offered). Entrypoint: `src/main.js`.
3. **Events:** `users.*.create`
4. **Scopes:** `databases.read`, `databases.write`, `users.write`
5. **Execute access:** leave empty (nobody can call it from the browser).
6. Deploy.

This Function gives every new user the `buyer` role and a profile. It is the reason a user can't promote themselves to admin from the browser.

## 6. Email (verification and password reset)
Appwrite sends these automatically using its default sender, so it works immediately. For your own Gmail: Settings → SMTP, host `smtp.gmail.com`, port 587, your Gmail address, and a Google **app password** (not your normal password). Gmail is fine for testing; move to Resend or Mailgun before real traffic.

## 7. Host the frontend
Push this folder to GitHub, then Sites → Create site → connect the repo (framework Other/static, no build command, output directory `./`). Or upload the folder manually to Appwrite Sites or any static host. Pages must be served over **https**, because browsers block ES modules and camera/GPS on plain file or http URLs. Then add that hostname as the Web platform (step 2).

## 8. Test
1. Open `signup.html` on the hosted URL and create an account.
2. You should land on the dashboard with a **buyer** chip. If the chip doesn't appear after about 6 seconds, the Function didn't run: check Functions → Executions.
3. Check your inbox for the verification email.

## Rules we're following
- No API keys in frontend code, ever. Only the Project ID is public.
- Anything involving roles, money, stock, or trust score runs in a Function, never in page JS.
- Every collection uses document-level permissions.

## Next up
Schema for shops, products, categories, orders and cart; then shop, winga and driver registration with selfie and document uploads to Storage.
