Tamil Jothidam web app

FILES
index.html   The whole app: welcome page, login, forgot password, social login buttons,
             birth form, horoscope photo, chart, saved charts, settings (Tamil, English,
             Malayalam, Hindi), AI support section.
config.js    AI_ENDPOINT (AI support) and AUTH_ENDPOINT (forgot password and social login).
README.txt   This file.

RUN
Open index.html in a browser, or upload the folder to a static host on your own domain
(for example Netlify or GitHub Pages). Use https.

LOGIN OPTIONS
- Show/hide password: the eye button in the password field. Works now.
- Forgot password: needs AUTH_ENDPOINT. The server sends the reset code by SMS or email.
- Google, Facebook, Microsoft, Apple ID: need AUTH_ENDPOINT and an app registered with each
  provider. Each provider's redirect URL must be your own domain, so these do not work on
  the claude.ai link. Apple requires a paid Apple Developer account.

SECURITY (in the browser)
- Passwords are salted and hashed with PBKDF2-SHA256 (200,000 rounds). Minimum 8 characters.
- An account locks for 1 minute after 5 wrong passwords.
- A session logs out after 10 minutes of inactivity.
- Content-Security-Policy and no-referrer are set in index.html.
- Local accounts and charts stay in this browser only. For real security, use the server
  for accounts: OTP or verified email, server-side sessions, an encrypted database and
  server-side rate limits.

AI SUPPORT
The browser must not hold an AI API key. The server receives JSON {question, chart, lang},
calls the AI API with the key kept on the server, and returns JSON {"answer": "..."}.

PHOTO
Resized and saved in the browser with the chart. The app does not read it.

PREDICTIONS
General traditional interpretations, not scientifically proven. Do not base medical, legal or
financial decisions on them.
