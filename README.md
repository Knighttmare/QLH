# Qween's Luxe House storefront

TanStack Start + React storefront for QLH.

## Local setup

1. Install Node.js 22.12+.
2. Copy `.env.example` to `.env` and add the provider settings when available.
3. Run `npm install`, then `npm run dev`.

The storefront, product options, cart, face preview, and navigation work without provider credentials. Paystack, Botpress Webchat, Supabase order persistence, receipt storage, tracking, and admin access require the matching environment variables and Supabase setup. Botpress loads the VdkEdge Webchat embed using `VITE_BOTPRESS_BOT_ID`; the Botpress loader is opened by the custom Help me choose button and its default launcher is hidden. Suggested questions are passed as Webchat conversation starters. The Botpress training instructions are in `public/qlh-botpress-training-prompt.txt` and supporting knowledge notes are in `public/qlh-botpress-knowledge.txt`.

The canonical storefront domain is `https://qlh.vercel.app`. Route metadata, Open Graph URLs, `robots.txt`, and `sitemap.xml` use that origin. Vercel permanently redirects the former `qweensluxehouse.com` hostnames to it; both hostnames must remain attached to the Vercel project and their DNS must point to Vercel for those redirects to receive traffic. Storefront photos are compressed JPEGs, while the brand favicon is supplied as ICO, 16×16/32×32 PNG, and Apple touch PNG.

## Product customizer deep links

The homepage accepts links in this form:

`/?hair=bone-straight&length=20&closure=5x5`

It focuses the matching product customizer, selects valid options, and shows the calculated item price. Configurable wigs support every whole-inch length from `5` through `40` inches.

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

Apply the complete schema in `supabase/schema.sql`. It creates the private `payment-receipts` bucket (10 MB file cap and JPG, PNG, WebP, or PDF MIME types), the protected `product_pricing` and `product_catalog` tables, persisted admin PIN throttling, the public-read-only `qlh-product-images` bucket (150 KB maximum), and the required `service_role` grants. Product image bytes are uploaded by a server function after checking `ADMIN_PIN`; receipt bytes go directly from the browser to Supabase Storage using a short-lived signed upload URL. The service role key never reaches browser code. Set Paystack's webhook URL to `/api/paystack-webhook` so successful bank transfer and USSD payments can update order status after checkout.

### Receipt uploads and deployment environment

Add these variables in Vercel under **Project Settings → Environment Variables**, for each environment where you want the feature enabled (Production, Preview, and/or Development), then redeploy:

| Variable | Required for | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Orders, receipts, tracking, and admin pricing | Project URL, such as `https://your-project.supabase.co`. Preferred server-side name. |
| `SUPABASE_SERVICE_ROLE_KEY` | Orders, signed receipt uploads, and admin pricing | Secret server-side key. Never prefix it with `VITE_` or expose it to browser code. |
| `ADMIN_PIN` | `/admin` access and admin order/pricing actions | Choose a private PIN and keep it server-side. Customer checkout and receipt upload do not require the admin PIN. |

`VITE_SUPABASE_URL` is supported only as a backward-compatible fallback if `SUPABASE_URL` is unset. Set `SUPABASE_URL` in Vercel going forward. The browser does not need `VITE_SUPABASE_PUBLISHABLE_KEY` for checkout, receipt upload, order storage, or admin pricing. This repo does not use another service-role environment variable name; use exactly `SUPABASE_SERVICE_ROLE_KEY`.

Run the full `supabase/schema.sql` in the Supabase SQL Editor once (or rerun it safely after code updates). This is required for the persistent admin PIN lockout: it stores a keyed hash of the client IP and locks that client for seven days after three incorrect PIN attempts within 15 minutes. Every admin read or write checks the PIN again on the server; dashboard/browser state is not treated as authorization. The schema keeps the receipt bucket private and configures its size limit and allowed MIME types. It grants `service_role` access to `orders`, `product_pricing`, and the rate-limit RPC, while denying `anon` and `authenticated` access. Signed receipt uploads do not need a public bucket or public Storage policy. The admin creates time-limited signed download links when staff view receipts.

Receipts are limited to 10 MB. Before creating a signed URL, the server accepts only JPG, PNG, WebP, or PDF MIME types and a positive safe-integer size no larger than 10 MB. Supabase enforces the same limits at storage. The file is uploaded directly from the browser, so receipt bytes do not pass through a Vercel Function request body. If an upload reports a bucket or access error, confirm the bucket ID is exactly `payment-receipts`, it is private, its size limit is at least 10 MB, and its allowed MIME types include JPG/JPEG, PNG, WebP, and PDF.

## Paystack checkout

Set these variables in Vercel under **Project Settings → Environment Variables** for each deployment environment you use, then redeploy:

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `VITE_PAYSTACK_PUBLIC_KEY` | Public; included in the browser bundle | Paystack public key used by the inline checkout. Use the key that matches the environment (`pk_test_…` for test mode or `pk_live_…` for live mode). |
| `PAYSTACK_SECRET_KEY` | Server-only; never prefix with `VITE_` | Required to initialize transactions, verify their status and amount, and support the legacy webhook signature. Use the matching secret key (`sk_test_…` or `sk_live_…`). |
| `PAYSTACK_WEBHOOK_SECRET` | Server-only | Optional signing secret (`whsec_…`) for timestamped `Paystack-Signature` webhooks. If unset, the handler checks the legacy `x-paystack-signature` HMAC using `PAYSTACK_SECRET_KEY`. |

The client reads only `VITE_PAYSTACK_PUBLIC_KEY`. The server reads `PAYSTACK_SECRET_KEY` in `src/utils/orders.server.ts` for transaction initialization and verification and in the webhook route. The server-only module boundary keeps the secret out of client assets; do not copy the secret into `VITE_*` variables, frontend source, or committed files. `.env.local` is ignored by Git.

Checkout validates and sanitizes the customer's name, phone, email, and delivery location on both the server-function boundary and before saving. It creates a pending QLH order on the server before opening Paystack. Transaction verification calls Paystack server-to-server with `PAYSTACK_SECRET_KEY`, checks the returned reference and success status, and matches the NGN amount against the total recalculated from the live server catalog/pricing before marking the order paid. Paystack does not return an HMAC signature for its transaction-verify API response; HMAC signature verification applies to incoming webhooks. Webhooks are checked against the raw request bytes with constant-time HMAC-SHA512 comparison (timestamp and replay-window checks for `Paystack-Signature`) and their amount/currency are matched against the saved server-calculated total. After verification, the existing flow opens WhatsApp with the QLH order reference. OPay still uploads a receipt to the private Supabase bucket, saves the order, and opens the WhatsApp confirmation flow.

If using Paystack webhooks, configure the endpoint as `https://<your-store-domain>/api/paystack-webhook`. The handler accepts the timestamped signature when `PAYSTACK_WEBHOOK_SECRET` is set and falls back to the legacy HMAC signature otherwise. Configure these security headers on all Vercel routes: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.

### Product pricing manager

The `/admin` Products & Pricing section can create catalog entries and edit product descriptions, sections, stock, base price, lengths, closures, and per-product colors. Product-card and try-on photos come from the real main image or the photo assigned to the selected color; no automatic color tinting is applied. Photo uploads are resized and compressed in the browser to WebP under 150 KB, then validated and stored in the public-read-only Supabase `qlh-product-images` bucket. The full `supabase/schema.sql` must be applied for product creation and image uploads. Only server functions with a valid `ADMIN_PIN` can write catalog/pricing rows or upload image bytes.

The try-on opens full screen and uses MediaPipe face landmarks and hair segmentation in the shopper's browser. Its WASM and model files are fetched on demand from jsDelivr, Google Storage, and Hugging Face; this does not call a paid inference API. Customer photos remain in browser memory and are never sent to the server. Non-transparent catalog photos are segmented into a hair cutout with a mannequin face opening; because model segmentation varies with the source photo, admins can upload an optional transparent WebP/PNG cutout for a product or individual color in `/admin`. A color-specific cutout takes precedence, then the product cutout; otherwise the selected color photo is segmented automatically.

In Supabase SQL Editor, run the new table statement from `supabase/schema.sql`:

```sql
create table if not exists public.product_pricing (
  product_id text primary key,
  is_hair boolean not null default false,
  base_price_10_inch integer check (base_price_10_inch is null or base_price_10_inch >= 1),
  unit_price integer check (unit_price is null or unit_price >= 1),
  colors jsonb not null default '[]'::jsonb check (jsonb_typeof(colors) = 'array'),
  updated_at timestamptz not null default now(),
  check (
    (is_hair and (base_price_10_inch is not null or unit_price is not null))
    or (not is_hair and unit_price is not null)
  )
);

alter table public.product_pricing enable row level security;
revoke all on public.product_pricing from anon, authenticated;
```

The storefront reads pricing through a server function and falls back to catalog defaults when no override exists. `/admin` reads and writes pricing only after checking `ADMIN_PIN`; keep `SUPABASE_SERVICE_ROLE_KEY` server-side. Length-priced hair uses a proportional 10-inch base plus the selected color fee scaled by length and the existing lace fee. Full Frontal and Messy Bun retain their existing flat-price behavior; the satin care set remains a single-price non-hair product.

Before launch, replace the example site host in `public/robots.txt` and `public/sitemap.xml` with the final storefront domain and add the supplied Google Search Console verification file.

## Deferred

Resend admin email notifications are intentionally paused until the custom domain is verified.
