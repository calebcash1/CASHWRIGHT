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

Live at **https://cashwrightconstruction.com** (www redirects to the apex, 301,
query string preserved so ad tracking parameters survive).

Hosted on Railway via Nixpacks. Railway runs `npm start` and injects `PORT`.
Health check is at `/healthz`. Pushing to `main` triggers a redeploy.
DNS and email run through Cloudflare.

## Lead form

The inspection form posts JSON to `POST /api/inspection`. The server validates,
rate limits per IP (5 accepted submissions per 10 minutes, failed validations do
not count), drops honeypot hits, then logs the lead before attempting to email
it. If mail fails the lead is still in the Railway logs, so a submission can
never vanish silently.

Delivery goes through **Cloudflare Email Sending** (REST API) from the verified
subdomain `send.cashwrightconstruction.com`. The customer's address is set as
`reply_to`, so replying to a lead notification answers the customer directly.

Railway variables:

| Variable | Required | Default |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | yes | none, must be set |
| `CF_ACCOUNT_ID` | no | the Cashwright Cloudflare account id |
| `LEAD_TO` | no | calebcash4k@gmail.com |
| `LEAD_FROM` | no | `Cashwright Site <leads@send.cashwrightconstruction.com>` |

Create the token in Cloudflare with the **Email Sending: Edit** permission.
Until `CLOUDFLARE_API_TOKEN` is set the endpoint returns
`{"ok":true,"emailed":false}` and the lead lands in the Railway deploy logs only.

## Email

Two separate Cloudflare services, deliberately kept apart:

- **Inbound**: Email Routing forwards `hello@cashwrightconstruction.com` to
  calebcash4k@gmail.com. MX, SPF and DKIM live on the apex domain.
- **Outbound**: Email Sending is onboarded on `send.cashwrightconstruction.com`
  with its own SPF and DKIM. Using a subdomain avoids an SPF collision with the
  inbound records, since a domain may only carry one SPF record.

## Still to replace before launch

| Placeholder | What it is |
| --- | --- |
| `(555) 014-2200` | Phone: header, hero, form, footer, schema |
| `5550142200` | Digits in the `tel:` links |
| `2016` | Founding year in the schema |

Testimonials in the `#work` section are placeholder copy. Swap for real reviews
before launch. The license number was deliberately left out; the footer and FAQ
say licensed and insured without a number.

## Brand

Derived from the Cashwright brand system. Palette: Slate `#12171C`,
Petrol `#1B2A33`, Brass `#B8873B`, Bone `#F2EEE6`. Display type Archivo,
body type Outfit. Brass never appears inside the wordmark.
