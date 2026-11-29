Tamil Jothidam web app

FILES
index.html          The app: welcome page, top-right member login and admin login, first-admin
                    setup, account requests, login by ID with an emailed code (live) or a shown
                    code (preview), birth form, photo, chart, saved charts, settings (Tamil,
                    English, Malayalam, Hindi), AI chat, admin page.
config.js           AI_ENDPOINT for the chat section (leave empty to turn it off).
supabase-setup.sql  Creates and updates the tables. Safe to run again.
api/setup.js        Creates admin01 from the login page (needs SETUP_KEY). Only while no admin exists.
api/signup.js       Account request. Emails every admin.
api/login.js        Step 1: login ID and password, then emails a 6-digit code.
api/verify.js       Step 2: checks the code and logs in.
api/admin.js        Admin page: overview, approvals, admins, roles, members, payments.
api/heartbeat.js    Counts active minutes while the app is open.
api/track.js        Saves a chart to history and counts the view.
lib/common.js       Shared code: database, passwords, sessions, IDs, email.

LOGIN IDs
- Admins: admin01 to admin05 (admin01 is the owner). Admins are capped at 5.
- Members: user01, user02, ... in the order they are approved.
- Members and admins log in with their ID, password and the emailed code.

SETUP (live site)
1. Supabase: SQL Editor > paste supabase-setup.sql > Run. Run it again after any update.
2. Resend (resend.com): sign up with kavinmuniyappan01@gmail.com and create an API key.
3. Vercel: deploy this folder, then Settings > Environment Variables:
   SUPABASE_URL                  Supabase Project URL
   SUPABASE_SERVICE_ROLE_KEY     Supabase service_role key (secret)
   SESSION_SECRET                a long random string (64 hex characters)
   SETUP_KEY                     a long random string; you type it once on the login page
   RESEND_API_KEY                from Resend
   OWNER_EMAIL                   kavinmuniyappan01@gmail.com
   MAX_ADMINS                    optional, default 5
   Then redeploy.
4. Open the site, press Admin login, fill in the first-admin form with your SETUP_KEY, and
   press Create admin ID. Then press Log out, and log in again with admin01.

PREVIEW
The preview has no server. It runs the same rules in the browser, so you can create admin01,
request accounts, approve them and manage admins. The login code is shown on screen instead of
being emailed. Preview data stays in that browser.

LIMITS
- Emails reach only OWNER_EMAIL until you verify your own domain in Resend.
- Passwords are never emailed. Admins share them in person.
- Accounts made before this update have no login ID until the SQL numbers them. Check them after running it.
- Payments are recorded by the owner. Paytm needs a merchant account and a server webhook.
- Client details are stored on the server. Tell people what is kept and why, and follow the
  Digital Personal Data Protection Act, 2023.
- Never share the service_role key or SESSION_SECRET.
