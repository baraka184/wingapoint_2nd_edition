# WingaPoint

Multi-role e-commerce and brokerage platform for Tanzania. Plain HTML, CSS and JavaScript frontend, Appwrite backend.

## Structure
```
index.html            redirects to login or dashboard
login.html  signup.html  verify.html  reset.html  dashboard.html
css/style.css
js/config.js          Appwrite endpoint + Project ID (only file to edit)
js/appwrite.js        Appwrite client
js/auth.js            auth, profile and error helpers
functions/on-user-create/   Appwrite Function (gives new users the buyer role)
APPWRITE_SETUP.md     full setup checklist
```

## Deploy
- **Site:** Appwrite Sites, connect this repo. Framework: Other / static, no build command, output directory `./`.
- **Function:** Appwrite Functions, connect this repo, root directory `functions/on-user-create`, entrypoint `src/main.js`.

See `APPWRITE_SETUP.md` for database, permissions and email setup.

## Security
Never commit API keys. Only the Project ID is public.
