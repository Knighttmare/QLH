# Qween's Luxe House storefront

TanStack Start + React storefront for QLH.

## Local setup

1. Install Node.js 22.12+.
2. Copy `.env.example` to `.env` and add the provider settings when available.
3. Run `npm install`, then `npm run dev`.

The storefront, product options, cart, face preview, and navigation work without provider credentials. Paystack, Botpress Webchat, Supabase order persistence, receipt storage, tracking, and admin access require the matching environment variables and Supabase setup. Botpress loads the VdkEdge Webchat embed using `VITE_BOTPRESS_BOT_ID`; the Botpress loader is opened by the custom Help me choose button and its default launcher is hidden. Suggested questions are passed as Webchat conversation starters. The Botpress training instructions are in `public/qlh-botpress-training-prompt.txt` and supporting knowledge notes are in `public/qlh-botpress-knowledge.txt`.

## Product customizer deep links

The homepage accepts links in this form:

`/?hair=bone-straight&length=20&closure=5x5`

It focuses the matching product customizer, selects valid options, and shows the calculated item price. Length choices currently supported by configurable wigs are `10`, `12`, `14`, `16`, `18`, `20`, `22`, `24`, `26`, `28`, `30`, `32`, `34`, `36`, `38`, and `40` inches.

Use these exact `hair` slugs:

| Hair | `hair` slug |
| --- | --- |
| Bone Straight | `bone-straight` |
| Pixies Curl | `pixies-curl` |
| Bouncy Hair | `bouncy-hair` |
| Yaki / Kinky Straight | `yaki-kinky-straight` |
| Burmese Curl | `burmese-curl` |
| Straight Hair | `straight-hair` |
| Deep Wave | `deep-wave` |
| Full Frontal | `full-frontal` |
| Messy Bun | `messy-bun` |
| Royal Satin Care Set | `royal-satin-care-set` |

Use these exact `closure` slugs:

| Closure option | `closure` slug |
| --- | --- |
| 2x6 | `2x6` |
| 5x5 | `5x5` |
| 6x6 | `6x6` |
| Full Frontal | `full-frontal` |

Example: `/?hair=deep-wave&length=24&closure=full-frontal`. Fixed-price products (`full-frontal`, `messy-bun`, and `royal-satin-care-set`) keep their flat price and do not use length or closure add-ons. Botpress should use the live storefront domain in customer links, never `localhost`.

## Supabase setup

Apply the schema in `supabase/schema.sql` and create a private `payment-receipts` storage bucket. Add the service role key only to server-side environment variables. Set Paystack's webhook URL to `/api/paystack-webhook` so successful bank transfer and USSD payments can update order status after checkout.

Before launch, replace the example site host in `public/robots.txt` and `public/sitemap.xml` with the final storefront domain and add the supplied Google Search Console verification file.

## Deferred

Resend admin email notifications are intentionally paused until the custom domain is verified.
