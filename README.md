# Kardivo website

A responsive, multi-page website built with semantic HTML, shared CSS, vanilla JavaScript, and a small Node.js SMTP backend.

## Project structure

```text
.
├── .env.example
├── .gitignore
├── index.html
├── contact.html
├── privacy-policy.html
├── terms-and-conditions.html
├── server.js
├── package.json
├── package-lock.json
├── assets/
│   └── images/
│       ├── kardivo-app-showcase.png
│       └── kardivo-logo.png
├── css/
│   └── style.css
├── js/
│   └── main.js
└── tests/
    └── contact-api.test.js
```

## Run locally

Install the dependencies and create a local SMTP configuration:

```powershell
npm install
Copy-Item .env.example .env
```

The environment template is preconfigured for Gmail SMTP and `hirenwordpress@gmail.com`. Generate a Google App Password (with 2-Step Verification enabled) and put it in `SMTP_PASSWORD`; do not use your regular Gmail password. Then start the website:

```powershell
npm start
```

Use Node.js 22.9 or newer. Visit <http://localhost:8080>. The Google Fonts stylesheet is optional; the site uses system-font fallbacks when it is unavailable.

Run the backend tests with:

```powershell
npm test
```

## Functional notes

- The mobile navigation is keyboard-accessible and shared across all pages.
- The contact form validates in the browser and posts to the same-origin `/api/contact` endpoint. The server validates fields and sends plain-text email through Gmail SMTP to `hirenwordpress@gmail.com`; submissions are not stored.
- SMTP credentials are read from `.env` at startup and must never be committed. `.env.example` contains the configured address and a placeholder for the Google App Password. Keep `SMTP_FROM` set to an address verified by your provider. Until a real App Password is configured, the form reports that email delivery is unavailable.
- For deployment, provide the SMTP credentials through the host's secret environment, set `HOST=0.0.0.0`, and expose the configured `PORT`; do not deploy the placeholder `.env.example` values.
- Google Play buttons link to the supplied internal-testing listing: <https://play.google.com/apps/internaltest/4701552947590697827>.
- The supplied hero artwork and logo are local assets. Three externally hosted app screenshots in the source returned HTTP 401, so the app showcase uses lightweight, locally rendered illustrations instead. These are illustrative previews, not live app screens.
