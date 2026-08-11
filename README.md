# CASHWRIGHT

Marketing site for **Cashwright Construction** (cashwrightconstruction.com).

Single-page site: roofing and exteriors lead generation, free-inspection form,
and brand architecture for the four divisions.

## Stack

Static HTML served by a zero-dependency Node server. No build step, no framework,
no npm dependencies. The entire site is one file: `public/index.html`.

## Run locally

```bash
npm start          # http://localhost:3000
```

Or just open `public/index.html` in a browser.

## Deploy

Deployed on Railway via Nixpacks. Railway runs `npm start` and injects `PORT`.
Health check is at `/healthz`. Pushing to `main` triggers a redeploy.

## Before launch: replace these placeholders

All live in `public/index.html`. There is a comment block at the top of that file
listing each one.

| Placeholder | What it is |
| --- | --- |
| `(555) 014-2200` | Phone: header, hero, form, footer, schema |
| `5550142200` | Digits in the `tel:` links |
| `hello@cashwrightconstruction.com` | Contact email |
| `Greater Metro Area` | Service area headline |
| `SERVICE AREA LIST` | City chips in the `#area` section |
| `LIC #000000` | License number: footer and schema |
| `2016` | Founding year in the schema |
| `FORM_ENDPOINT` | The inspection form currently fakes success. Wire it to Formspree or Netlify Forms. Instructions are inline at that spot. |

Testimonials in the `#work` section are placeholder copy. Swap for real reviews
before launch.

## Brand

Derived from the Cashwright brand system. Palette: Slate `#12171C`,
Petrol `#1B2A33`, Brass `#B8873B`, Bone `#F2EEE6`. Display type Archivo,
body type Outfit. Brass never appears inside the wordmark.
