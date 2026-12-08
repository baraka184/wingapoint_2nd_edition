# WingaPoint

Multi-role marketplace for Tanzania: buyers, verified shops, wingas (brokers) and delivery drivers, with escrow payments. Plain HTML, CSS and JavaScript on the front, Appwrite as the backend. In development.

## Pages (ported from the original WingaPoint, same design)
```
index.html  login.html  signup.html  otp.html  forgot.html  new-password.html
dashboard.html   profile.html
CSS/        original stylesheets
IMAGES/     logo
js/config.js        Appwrite endpoint + Project ID (the only file to edit)
js/wp.js            all Appwrite calls (auth, products, orders, profile)
js/vendor/appwrite.js   Appwrite web SDK, bundled so no CDN is needed
functions/on-user-create/   gives new users the buyer role
scripts/setup-schema.mjs    creates the 21 database tables (run once)
```

## Not ported yet
Shop, Winga and Driver registration, the standalone marketplace page, checkout and cart, admin and superadmin dashboards, escrow payout.

## Deploy
See `APPWRITE_SETUP.md`.

## Security
Never commit API keys. Only the Project ID is public.
