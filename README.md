# Kardivo website

A responsive static website built with semantic HTML, shared CSS, and vanilla JavaScript. It has no Node.js runtime or SMTP backend requirement.

## Project structure

```text
.
├── index.html
├── contact.html
├── privacy-policy.html
├── delete-account.html
├── terms-and-conditions.html
├── assets/
│   └── images/
│       ├── kardivo-app-showcase.png
│       └── kardivo-logo.png
├── css/
│   └── style.css
├── js/
│   └── main.js
```

## Run locally and deploy

Open `index.html` directly for local browsing, or publish the HTML, CSS, JavaScript, and assets to any static web host. No build or server setup is required. The Google Fonts stylesheet is optional; the site uses system-font fallbacks when it is unavailable.

## Functional notes

- The mobile navigation is keyboard-accessible and shared across all pages.
- The contact form submits directly to FormSubmit at `hirenwordpress@gmail.com`. FormSubmit handles delivery; no SMTP credentials or backend are used. Complete FormSubmit's email activation if prompted.
- Google Play buttons link to the supplied internal-testing listing: <https://play.google.com/apps/internaltest/4701552947590697827>.
- The supplied hero artwork and logo are local assets. Three externally hosted app screenshots in the source returned HTTP 401, so the app showcase uses lightweight, locally rendered illustrations instead. These are illustrative previews, not live app screens.
