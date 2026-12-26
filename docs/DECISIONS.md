# Decisions log

## D-00 The prototype outranks the Handoff (owner ruling)

The owner edited the prototypes after writing `Handoff.md`. Wherever the two disagree, **what the prototype renders wins**.

- Tokens are taken from the prototype source: colours, type, spacing, radii, shadows and motion.
- The Handoff fills gaps the prototype doesn't cover: the data model, integrations and server rules.

The owner's own rulings (D-01 to D-05) and the brief's explicit requirements still apply on top of the prototype. Those requirements are pickup-only rentals, hover gating, reduced motion, the OTP on manage booking, and security rules. Each place where the build adds to the prototype is listed in this log.

Source-of-truth order: **rendered prototypes** (`design/*.dc.html`) → `design/Handoff.md` → `design/uploads/2-ATTACH-hotel-a-wise-spec.md` → build brief (see D-00).

Each entry gives the conflict, the ruling and why. Entries marked **(owner ruling)** come straight from the owner, WISDOMSKA(SENYA). Entries marked **(open)** have a default but are waiting on an answer.

## D-01 Rentals are pickup only (owner ruling, reconfirmed 26 Oct)

**Conflict:** `Checkout.dc.html` still carries delivery, zone and `#track` code. The Handoff says reserve and collect, with no delivery and no public tracking page.

**Ruling:** Follow the Handoff.

- There is no delivery option and no tracking page. Customers are notified at every status change.
- `delivery_zones` and `rental_orders.fulfilment` stay in the schema, disabled by the `rentals.deliveryEnabled = false` setting, so delivery can be switched on later without a migration.

## D-02 Reminders "the day before delivery" mean pickup (owner ruling)

Reminder jobs run the day before check-in, the day before pickup, and on the morning of the return day.

## D-03 Bundles without delivery (owner ruling)

- Bundles (packs, 8–10% off) are kept.
- Delivery fees are dropped.
- The setup fee (GHS 150) appears only as a line in venue quotes.

## D-04 No demo accounts or demo data anywhere (owner ruling)

- The prototype's `admin@hotelawise.com / admin@123` and `kojo@hotelawise.com / staff@123` logins, and the "Reset demo data" button, do not exist on **production or preview**.
- On every environment, the first Super Admin is created with `scripts/create-super-admin.ts`, then must change the password and enrol TOTP on first sign-in. Other users are invited.
- Deployed databases hold only the real catalogue (rooms, rates, venues, rental items, content, photos). The prototype's sample guests, bookings, orders and revenue are not seeded.
- Automated tests create their own users and fixtures on a throwaway Neon `ci` branch, against a Worker built and run inside CI.

## D-05 Hosting: Cloudflare + Neon instead of Vercel + Supabase (owner ruling)

| Docs say                          | Replaced by                   |
| --------------------------------- | ----------------------------- |
| Vercel                            | Cloudflare Workers (OpenNext) |
| Supabase Postgres                 | Neon                          |
| Supabase Auth                     | Better Auth                   |
| Supabase Storage / object storage | Cloudinary                    |
| Vercel Cron                       | Cloudflare Cron Triggers      |

Correctness never depends on cron timing: expired holds are treated as expired in every query.

## D-06 Rental order statuses

**Conflict:** The spec has delivery stages; the Handoff has pickup stages.

**Ruling:** Handoff.

- Statuses run `pending_payment → reserved → ready_for_pickup → collected → returned → completed`, with `cancelled` reachable from any state before `collected`.
- Moving a card back a stage requires a reason, which is written to `order_status_events` and to the audit log (Handoff).

## D-07 Heading font: Cormorant Garamond (prototype)

**Conflict:** The Handoff tokens say Newsreader. The website, checkout and admin prototypes all use Cormorant Garamond for display type.

**Ruling:** Cormorant Garamond, loaded with `next/font/google`. The display sizes, weights and italics are the prototype's.

## D-08 Hero headline (prototype)

**Conflict:** The spec bans "unforgettable memories" and proposes "Arrive at 3am. We'll have the light on." The prototype seeds "Your gateway to unforgettable memories", which is also the old site's line.

**Ruling:** Use the prototype's copy. It's CMS-editable in Content › Home page.

## D-09 Hero by time of day (prototype)

**Conflict:** The Handoff asks for a separate night hero, the front-desk photo with a night grade. The prototype renders the same photo hero by day and by night.

**Ruling:** Follow the prototype.

- There is one photo hero, using the prototype's image and overlay.
- The prototype's `night()` logic (Accra hour, 18:00–06:00) is ported as-is: the hero CSS variables, the lamp-coloured accent word and the "desk lamp is on" line, wherever the prototype renders them.
- The time of day is decided on the client, so the cached HTML stays shared.

## D-10 Executive Plus

**Conflict:** The prototype shows Executive Plus with its own code, `EXE+`.

**Ruling:**

- **Display:** exactly as the prototype does (`EXE+` in admin tables, "Executive Plus" in names).
- **Storage:** a rate variant of the EXE room type, so availability, the tier select and pricing share one model.

## D-11 Manage booking needs a one-time code

**Conflict:** The Handoff says ref + phone. The brief adds an OTP.

**Ruling (owner-confirmed 26 Oct):** This is an addition to the prototype, required by the brief. It is styled in the prototype's manage-booking visual language. Use ref + phone + a 6-digit OTP, sent by email (SMS when enabled). It expires after 10 minutes, allows 5 attempts and is rate-limited.

**Why:** References are short, and a phone number is often known to others. This is standard practice for self-service changes involving money.

## D-12 Pay at hotel

**Ruling:** Store `status = confirmed` with `payment_status = unpaid` ("Confirmed – unpaid" in the UI). No-shows are handled by policy settings (`noShowCharge = first_night`).

## D-13 Holds and the exclusion constraint

**Conflict:** The Handoff holds a rate variant, but a per-room `EXCLUDE` constraint can't see variant-level holds.

**Ruling:**

- A hold allocates a concrete room (first free room of the variant), so it takes part in the constraint.
- Every allocating transaction first deactivates expired holds that overlap the requested range.
- Cron only tidies up.

## D-14 Rental payment (prototype)

**Conflict:** The spec says pay a deposit or in full. The seed list says "rental deposit 50%".

**Ruling:** Follow the prototype checkout. There are two choices:

- Pay online now: the full rental plus a refundable security deposit.
- Pay when you collect: items are held until 10am on pickup day.

There is no 50% option.

## D-15 Payment lands after the hold expired

**Ruling:**

- The webhook re-attempts the allocation. If the room or stock is still free, the booking or order is confirmed as normal.
- Otherwise a full refund is issued through the Paystack Refund API, the guest gets an apology email with alternatives, and staff get an alert.

This matches common OTA practice: never keep money for inventory you can't deliver.

## D-16 Status notifications channel

The Handoff says customers get SMS updates. SMS is off by default (no budget), so email goes out at every step, and SMS is added automatically when `SMS_PROVIDER` is set.

## D-17 Review fixes that must stay fixed (from `design/uploads/pasted-*.png`)

**Public site**

- The mobile booking bar fits at 360–390px, with no clipped cells.
- The sticky "Book" and WhatsApp buttons never cover form fields or content.
- The mobile menu sheet is full width and includes a "Book a room" CTA.
- The sticky header never covers page titles (`scroll-padding-top` + an offset on the Rent hero).
- The hero tint covers the whole image.
- Date fields use the custom DateRangePicker with the "Sun 25 Oct" format, never the native mm/dd/yyyy picker.
- The guest count uses a stepper or a styled slider.
- Phone rows are labelled properly: "Reception" plus alternates, never "Also" twice.

**Admin shell**

- The sidebar collapses, with an edge toggle tab.
- The user card truncates the name and opens an account menu (My account, role, Settings, Light/Dark, Sign out).
- The content uses the full width, with no empty band or stray clipped element.

**Dashboard**

- The donut legend is stacked, with no overlap.
- Dates use one format: "27 Sep" (en-GB, `MMM` short).

**Room status board**

- The name truncates before the check-out date does.

**Rental inventory**

- Action icons sit in fixed slots.
- Tooltips don't cover neighbouring rows.
- Toasts don't cover tables.

**New booking**

- The modal and wizard are centred and wide enough.
- Values never truncate.
- Room types are shown by name.
- Close, Back and Continue have accessible names.

**Kanban**

- Icon buttons are labelled.
- The "Nothing here" empty state is kept.

**Every environment:** there is no "Reset demo data" (D-04).

## D-18 Contact numbers (confirm with the hotel)

**Conflict:** The spec says reception is +233 55 555 7090, with +233 54 012 0400 and +233 55 555 7033 as the other numbers. The old site's footer lists +233 54 012 0400.

**Ruling:** Seed the spec values. All of them are editable in Settings › Contact and feed every tel:, wa.me and footer link.

## D-19 Hovers and reduced motion

- The prototype's hovers aren't gated. All hovers use a Tailwind `hover-hover:` variant, defined as `@media (hover:hover) and (pointer:fine)`.
- Under `prefers-reduced-motion`, motion is replaced by opacity-only transitions. Animations are not removed, as the prototype does with `animation-duration:1ms`.

## D-20 Command palette motion (prototype)

The prototype's palette and overlay motion is kept as designed. Durations stay within the prototype's motion tokens.

## D-21 Admin dark palette (prototype)

**Conflict:** The Handoff lists a navy dark theme (bg `#07072B`, panel `#0E0E3E`).

**Ruling:** Use the prototype's neutral dark tokens:

| Token        | Value                                               |
| ------------ | --------------------------------------------------- |
| `--bg`       | `#111113`                                           |
| `--panel`    | `#1A1A1D`                                           |
| `--side`     | `#18181B`                                           |
| `--lane`     | `#151517`                                           |
| `--ink`      | `#EDEDEF`                                           |
| chart        | `#9A9CE0`                                           |
| `--green`    | `#5BC08A`                                           |
| `--red`      | `#F2857A`                                           |
| `--amberInk` | `#F2B544`                                           |
| lines        | `rgba(255,255,255,.08)` and `rgba(255,255,255,.16)` |

All tokens are copied from `Admin.dc.html`. Dark-mode visual tests compare against the reference screenshots in full.

## D-28 Password hashing runs in Postgres (owner ruling: everything on free plans)

**Measured:** scrypt on the Worker costs ~96 ms of CPU per password check. Workers Free allows 10 ms per request. The owner won't pay for Workers for now, and weakening the hash is not allowed.

**Ruling:** passwords are hashed with **bcrypt at cost 12, computed by Postgres (`pgcrypto`)**.

- Time a Worker spends waiting on the database doesn't count as CPU. A password check now costs the Worker ~1.4 ms; the hash itself takes ~250 ms on the database.
- bcrypt cost 12 is above the OWASP minimum (cost 10), so strength is kept.
- bcrypt reads only 72 bytes, so passwords longer than 72 bytes are refused rather than silently cut.
- The password travels to Neon over TLS, as every query does. Statement logging stays off.

## D-29 Page cache on Workers KV instead of R2

R2 needs a payment method on file, even on its free tier. The ISR cache uses Workers KV instead (free, no card); on-demand revalidation tags stay on D1.

The free KV write allowance (1,000 a day) is far above what a 16-room hotel's content edits produce.

## D-30 Preview site behind a password instead of Cloudflare Access

Cloudflare Zero Trust (Access) asks for a payment method at sign-up. `preview.hotelawise.com` is instead protected by HTTP Basic auth in `src/proxy.ts`:

- Any username; the password is `PREVIEW_PASSWORD`.
- Fails closed if no password is set.
- Sends `noindex` on every response.

The Paystack webhook and `/api/health` stay reachable.

## D-31 Workers Free bundle limit

The compressed Worker must stay under 3 MiB; it is 2,232 KiB after milestone 1. CI fails above the limit.

- Admin-only libraries load with `dynamic()`.
- If the full app outgrows it, `/admin` moves to its own Worker on `admin.hotelawise.com`, which is also free.

## D-32 No CodeQL on the private repository

GitHub code scanning (CodeQL) on a private repository needs GitHub Advanced Security, which is paid. The workflow is removed. Instead:

- Dependabot (free) watches dependencies.
- ESLint runs on every pull request.
- The security pass in milestone 7 adds a dependency audit (`pnpm audit`) to CI.

If the repository is ever made public, CodeQL can come back at no cost.

## D-33 No WhatsApp float or header clock (prototype)

**Conflict:** The Handoff and the spec list a floating WhatsApp button, and a live Accra clock in the nav. The final prototype removed both.

**Ruling:** Follow the prototype. WhatsApp and phone links stay where the prototype puts them:

- Getting here
- Contact
- the room booking card
- checkout

## D-34 First-load knot loader

The prototype shows a full-screen Nyansapo loader ("Turning the key…") on first load.

**Ruling:** Keep it, but only on the first page view of a browser session. It is CSS-only and fades out by 650 ms, so it never blocks rendering or delays the largest paint for the Lighthouse budget.

## D-27 Repository (owner ruling)

**Conflict:** The brief asks for a new repo, `hotel-a-wise`.

**Ruling:** The owner chose the existing private repo `wisdomska/hotelawise`. Package and Worker names: `hotelawise` (D-49).

## D-35 Receipts go by SMS and email, not WhatsApp

**Conflict:** The prototype's copy says receipts arrive "by SMS and WhatsApp". Sending WhatsApp messages needs the WhatsApp Business API, which isn't part of v1.

**Ruling:** Say only what happens: receipts go by SMS (once an SMS provider key is set) and by email when the guest gives one. The wording on step 2 and the confirmation page says exactly that.

## D-36 Manage my booking asks for a code

**Conflict:** The prototype finds a booking with the reference and phone alone, and shows a demo hint. The owner asked for the OTP to work, and there are no demos anywhere (D-04).

**Ruling:** Reference + phone sends a 6-digit code to that phone (and email, if on file). The code lasts 10 minutes, allows 5 tries, and at most 3 codes go out per booking in 10 minutes. A correct code gives a signed pass for that one booking for 30 minutes. The demo hint is gone.

## D-37 The payment sheet waits for Paystack, with no test buttons

**Conflict:** The prototype's payment sheet has "Approve" and "Decline" buttons to simulate Paystack.

**Ruling:** The sheet is real. MoMo sends a prompt to the guest's phone (Telecel's voucher step included), card payments open Paystack's own window, and the sheet polls until Paystack verifies. It gains a "No prompt? Close and try again" link, so nobody is stuck if a prompt never arrives. Confirmation still comes only from verified transactions (webhook, or the same check run on demand).

## D-38 Hold countdowns use the time remaining, not the clock

A phone with its clock set wrong would show a fresh hold as expired. The server returns how many milliseconds the hold has left, and the page counts down from when it received that.

## D-39 The Worker is built with webpack

Turbopack bundles server code once for pages and again for route handlers (auth, Paystack webhook, calendar files), which put the Worker at 2.66 MiB of the free plan's 3 MiB. A webpack build shares those modules and comes to 2.30 MiB with the same routes. Local development and the e2e server keep Turbopack; only `pnpm cf:build` (set in `open-next.config.ts`) uses webpack.

## D-40 Rate limits are counted in Postgres, not Upstash

Upstash is blocked on the owner's network (Sophos), and adding another service only for counters isn't worth it. Each check is one atomic upsert on a `rate_limits` row (`env:rule:caller`), a fixed window per rule, so every Worker isolate shares the same count. If the database can't be reached the check falls back to the isolate's in-memory window instead of turning guests away. Windows older than a day are deleted by the nightly housekeeping job.

## D-41 The preview site is open to anyone with the link

The owner asked for the preview to open without a password. `PREVIEW_GATE=off` in `wrangler.jsonc` turns the Basic-auth gate off; every page still sends `X-Robots-Tag: noindex, nofollow` and robots.txt disallows everything, so search engines stay away. Payments on preview use Paystack test keys only. Setting `PREVIEW_GATE` to `on` brings the password back.

## D-42 Two-step sign-in for Super Admins is a setting, off for now

The brief made authenticator codes mandatory for Super Admins. The owner asked to turn that off. It is now the `security.requireTwoFactor` setting (default off; Settings › Security will show it). Anyone who has already set up an authenticator is still asked for a code. Trade-off, stated plainly: with it off, a Super Admin password alone opens everything, including refunds and user management, so it should be turned on again before real money flows.

## D-43 Cron jobs run inside the app, through an internal request

The Worker's `scheduled()` handler is bundled by Wrangler outside Next.js, so server code that relies on Next.js (the settings cache, `server-only` modules, the database setup) can't run there. When a Cron Trigger fires, the handler now calls the app's own fetch handler with `POST /api/cron/<job>`. The request never leaves the Worker and carries a key derived from `BETTER_AUTH_SECRET`; anything else gets a 404. The jobs:

- every 15 minutes: release lapsed booking holds; mark unpaid pay-at-pickup orders cancelled after 10:00 on pickup day (stock was already free; this tells the desk and the customer).
- 07:00: day-before reminders for check-in, rental pickup and rental return, at most 60 a run (Resend's free plan sends 100 emails a day). Each is stamped when sent, so a retried run sends nothing twice.
- 02:00: housekeeping. Spent guest and sign-in codes, finished rate-limit windows, expired sessions, and sign-in history older than 180 days. Bookings, orders, payments and the audit log are never pruned.

## D-44 Super Admins add, retype and remove rooms

The owner asked for rooms to be changeable from the admin, since the building will change. Rooms & rates › Room status has **Add room** (a number and a room type); the room drawer has **Change type** and **Remove room**. Changing type or removing is refused while the room has a guest or any stay from today on, so no booking is left without a room. A room that was never booked is deleted. One with history gets the new `retired` status instead: it leaves the board, the website and every availability count, but past bookings, invoices and reports keep its number. Adding the same number again brings it back.

## D-45 Content-Security-Policy: nonces where pages render per request

The plan called for a strict nonce-based CSP. A nonce has to be in the HTML, but the marketing pages are pre-rendered and cached (which keeps them fast and inside the free plan's CPU budget), so they can't carry one. The admin, booking, manage and confirmation pages (always rendered per request, and the ones with money and personal data) get a fresh nonce on every response: only scripts Next.js stamps can run. The cached pages allow inline scripts but keep every other rule. Everywhere: scripts only from the site and Paystack, frames only from Paystack and Google Maps, no plugins, no framing of our pages, forms post only to us. The root layout's one inline script is allowed by its hash. `tests/e2e/security.spec.ts` fails on any policy violation.

## D-46 Public forms never change an existing customer's details

Customers are matched by phone number. Public booking, rental and venue forms used to update an existing customer's name and email, which let someone who knew a guest's phone and booking reference redirect that guest's manage-booking code to their own email. Now public forms only create new customers; an existing customer's name and email change only at the front desk, where staff see the guest. A returning guest who types a new email keeps the one on file until the desk updates it.

## D-47 Idle sign-out enforced on the server, at most 30 minutes

Settings › Security › "Sign out after" was only applied in the browser. The server now ends a session idle for longer than the setting. Better Auth's own session lasts 30 minutes from the last activity, so the setting now runs from 5 to 30 minutes.

## D-48 Admin dark theme in night navy, checked for contrast

The dark theme was a neutral grey. It is now a navy darker than the brand's own (`#000020` page, `#08082F` panels, against `#000063` and `#00003A`), so it reads as Hotel A-Wise. Every text colour on it is at least 4.5:1, text fields have their own outline colour (`--field`) at 3:1 in both themes (WCAG 1.4.11), and white text on the green bars was swapped for navy where white fell short. `tests/e2e/admin-a11y.spec.ts` runs axe on every screen in both themes so a new colour can't slip below AA.

## D-49 Everything public is named `hotelawise`

The owner wants the name written as one word. The Workers are `hotelawise` (production, `hotelawise.wisdomska.workers.dev`) and `hotelawise-preview` (`hotelawise-preview.wisdomska.workers.dev`); the preview Worker was renamed in place, so its secrets carried over. The Turnstile widgets, the package name and every downloaded file name (invoices, calendar files, exports, backup codes) follow. Three internal names stay as they were, because renaming them would mean moving data: the Cloudinary photo folder `hotel-a-wise/`, the D1 tag-cache databases `hotel-a-wise-tags*`, and the cron key's salt string. None of them is visible to guests.

## D-50 One Cron Trigger per Worker

The Workers free plan allows 5 Cron Triggers per account, and preview and production asked for 3 each, so the first production deploy was refused. Each Worker now has a single 15-minute trigger; `cronJobs()` in `src/lib/cron.ts` adds the 07:00 reminders and the 02:00 housekeeping to the run that starts in that quarter hour. Accra is on UTC all year, so the times need no conversion. Two of the five slots are used, leaving room for a third environment.

## D-51 Turnstile runs invisibly

The owner doesn't want a "Verify you are human" box anywhere. Both Turnstile widgets (production and preview) are set to Cloudflare's invisible mode and the site renders them with `size: 'invisible'`: the check runs in the background on every form, and the server still verifies each token before a hold, order, enquiry or message is accepted. The trade-off is that a visitor Cloudflare can't clear silently gets the form's error message instead of a checkbox to tick; they can call reception.

## D-52 No password on New booking

At the owner's request, creating a desk booking no longer asks for the staff member's password, even when the guest pays at the desk straight away. The permission check stays (taking money still needs "Take payments at the desk"), the payment is in the audit log under the staff member's name, and the amount is the booking's own price. Recording a later payment, refunds and every other money or account action still ask for the password.

## D-53 Venues live on the rentals page

Hiring the compound or the conference room is renting too, so `/venues` became a section of the rentals page (`/rent#venues`, "Rentals & venues"). The old address redirects there permanently, so links and search results keep working. The header, footer, checkout tabs, sitemap and home page all point to the section. The admin keeps its separate Venues screen, because enquiries and quotes are different work from rental orders; only the Content screen's page list changed. The same batch took Tablecloth and Chair cover off sale: they are archived, not deleted, so past orders that included them still print correctly.

## D-54 Phone numbers print as one unbroken run

The owner wants numbers shown without spaces (`+233555557090`, `0555557090`), so they copy and dial exactly as shown. `formatPhone` and `formatPhoneLocal` print them that way across the site, the admin, receipts and messages, and the placeholders and error examples match. Input still accepts spaces, dashes and brackets.

## D-55 The site never shows how many rooms are left

The owner doesn't want guests to see room counts. Room cards, the room page and the booking page say "Sold out" when nothing is free and nothing otherwise; "3 left tonight", "Last one" and the like are gone. The server sends only free (1) or sold out (0) per room type, so the counts aren't in the page data either. The admin still shows real availability. Rental stock follows the same rule: items say "All booked" when none are free and nothing otherwise. Asking for more than is free gives "We don't have that many free for those dates" without a number. The rentals page still needs the free count per item to cap the quantity, so that number stays in its page data.

## D-56 A font check runs on every build and every deploy

Once, every serif heading and mono label fell back to sans on the live sites: the `<html>` tag carried font classes the loaded CSS didn't define. Only the deployed build showed it; a local build of the same code was consistent, and the e2e and visual tests (which build differently) passed. `scripts/check-fonts.mjs` now checks that every font class on `<html>` is defined in the stylesheets that page links. It runs three times: in CI after the Worker build, in the deploy before uploading, and against the live site straight after each deploy (with retries while the new version spreads). The last one can't stop a bad deploy, but it turns the run red within a minute instead of waiting for someone to notice.

## D-57 Deploy secrets are repository secrets, so the repo can be private on GitHub Free

The owner wants the repository private, on GitHub's Free plan, which offers environments (and their secrets) to public repositories only. The deploy and preview-version workflows no longer name an environment; they read repository-level Actions secrets instead: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (one Cloudflare account serves both Workers) and `DATABASE_URL_MIGRATE_PRODUCTION` / `DATABASE_URL_MIGRATE_PREVIEW`, picked by branch. What's lost is environment-level separation: any workflow on any branch could read the production database URL. Pushes to `main` and `preview` are limited to the owner, and the workflows only run on those branches and on pull requests into `preview`, which never touch production. Private repos on Free also get 2,000 Actions minutes a month; CI and a deploy use roughly 10–15 minutes per push.

## D-58 CI is trimmed to fit GitHub Free's private-repo minutes

As a private repo on GitHub Free, Actions gets 2,000 minutes a month, and CI had been using about 14 minutes a run (half of it E2E), about 1,500 minutes a month. CI now skips pushes to `preview` (always a fast-forward of `main`, already checked), skips changes that only touch Markdown, `docs/` or `LICENSE`, and on a push to `main` skips E2E when the commit is a squash-merged pull request whose E2E already passed. Direct pushes to `main` still run everything, and the deploy keeps its own checks (font check before upload and on the live site). Expected use is roughly half of before.

## D-59 The scheduled job runs three times a day, not every 15 minutes

Neon's free plan gives the project 100 compute-hours a month, and the 15-minute job used it all with almost no guests. Every run woke the database, which then stayed on for Neon's 5-minute idle timeout: about 8 hours a day for each of production and preview, roughly 120 compute-hours a month at the smallest size. The job only tidies up (lapsed holds, unpaid pay-at-pickup orders), and every query already treats those as released (D-13), so it doesn't need to run often. The trigger is now `0 2,7,10 * * *`. Every run tidies; 07:00 adds the reminders and 02:00 the housekeeping; 10:00 marks that day's unpaid pay-at-pickup orders cancelled and tells the customer (previously within 15 minutes of 10:00, now at 10:00). The job is renamed `tidy`, and the old trigger string still maps to it. Expected database time from the job falls from about 8 hours a day per branch to about 15 minutes.

## D-60 Optimisation pass: load third-party code only when it's needed, let the database sleep, faster CI

Measured on the live site before changing anything:

- Turnstile, through the footer newsletter form, loaded on every page. That was 2–6 MB of scripts and frames (uncompressed), loaded twice on the contact page.
- The home page's Google Maps embed was about 2 MB of map scripts. The browser's own `loading="lazy"` still fetched it at page load.

Changes:

- **Turnstile loads on first use** (`<Turnstile lazy>` on the newsletter, contact and venue forms). It starts when someone focuses or presses inside the form. A submit that beats the check waits for it, up to 8 seconds, then goes through; the server verifies every token as before. Tested with Cloudflare's always-pass test secret and a stubbed widget: no Turnstile before touching a form, one submit each, success on all three forms, and the server's usual message when no token arrives. The booking and rentals checkouts still load it up front, because their first step needs it.
- **The map loads near the viewport** (`LazyMap`, IntersectionObserver with an 800 px margin), keeping its size so nothing shifts.
- **Fewer database wake-ups.** Site data is cached for a day instead of an hour, because admin changes already expire it at once (D-59). The "sold out tonight" check is cached for an hour instead of 5 minutes; holds, releases, bookings and admin changes still expire it at once, and the booking page always checks live.
- **CI** runs E2E with 2 workers. Left unset, Playwright used one worker on the 2-core runners private repos get, which took E2E from about 7 to 10 minutes. It also caches `.next/cache` for both builds.

Looked at but left alone:

- **Worker size** is 2,464 KiB of the 3,072 KiB limit. The two near-duplicate Better Auth chunks are Next.js's separate server and action layers, which can't safely be merged.
- **Server CPU per request** is mostly the cold start of the Next.js runtime.
- **Admin polling:** the admin's 15-second timers are on-screen clocks and don't touch the server.

## D-61 The Cloudflare adapter is pinned to 1.20.13

The 24 November dependency update took `@opennextjs/cloudflare` from 1.20.13 to 1.20.18, which brings `@opennextjs/aws` 4.2.0. That version reads cookies with `cookie.default.parse`, and the cookie library it bundles (1.1.1) has no default export. Every request that carried any cookie therefore crashed with Cloudflare error 1101 ("Worker threw exception"), on every page of both sites, before the app ran. Requests without cookies, which is all that curl and the test suites sent, worked, so nothing caught it until the admin, where a browser always has cookies, stopped working.

The adapter is pinned to exactly 1.20.13 (with `@opennextjs/aws` 4.1.12), reproduced and verified in the local Worker runtime: crash with 1.20.18, none with 1.20.13. `scripts/check-worker-cookies.mjs` now runs in CI after the Worker build: it starts the built Worker and requests a page with a cookie. Dependabot ignores newer adapter versions until a release fixes this and that check passes on it.

## D-62 People can be removed from Users & permissions

Deactivating someone keeps their email taken, so a person invited with the wrong details, or who has left, could never be invited again. Admins with Users & permissions can now remove anyone except themselves and the last active Super Admin. Removal deletes the account outright when nothing refers to it. When past bookings, payments, refunds or other records still name them as the person who acted, the account row stays so those records keep their history: it is signed out, loses its password, grants and two-step sign-in, is banned, is renamed "(removed)", and its email becomes `removed-<id>@removed.invalid`, which frees the real address and hides it from People. Both paths are written to the audit log.

## D-63 Guests pick their room number

After choosing a room type on the booking page, a small "Pick your room" list opens under it with the free room numbers of that type for the chosen dates, and the first one is picked by default. The hold is placed on that exact room. If someone takes it in the meantime the guest is told and the list refreshes. The number shows in the booking summary, on the confirmation page, in the confirmation and reminder messages and on Manage booking. This replaces the part of D-55 that hid how many rooms are left: the list of free numbers shows it. If a stay is later moved to other dates, the desk or the system may assign another room of the same type, and the guest sees the new number on Manage booking. The desk's New booking modal no longer claims the room "comes off the website" on save. A room type still only sells out when every room of that type is taken.

## D-64 Double is now Twin (TWN)

The Double room type (DBL) is renamed Twin (TWN) everywhere: its code, name, rate rules, promo codes, content and photo slots. Migration 0008 renames the stored data and can run more than once. `/rooms/DBL` redirects permanently to `/rooms/TWN`.

## D-65 Extra guests pay per night

Each room type has "Price covers (guests)", editable in Rooms & rates, next to "Sleeps" (the most guests allowed). Every guest above the covered number adds the extra-guest fee per night (Settings › Stay & services, GHS 50 to start). Types cover 2 guests, except Twin, which covers 4. Standard sleeps 2 at most. The booking page, the room page, checkout, the desk and date changes all show it as its own line. Standard Plus (STD+, GHS 200) is a tier of Standard. It stays off the website until rooms are moved into it.

## D-97 Dashboard date filter, gross / refunds / net, every balance owed

The dashboard has a date filter: Today, Yesterday, Last 7 days, Last 30 days, This month and Last month. The cards follow it: Gross revenue (money received, compared with the period before), Refunds made (sent back in the period), Net revenue (gross less refunds), occupancy, arrivals and departures, and rental pickups and returns. The Last 7 days card is gone. Outstanding payments now adds up every live booking and rental order whose total is more than what's been paid, including confirmed or checked-in stays left unpaid or with items added to the bill; before, it only counted ones still marked pending payment. On Add to bill, the two choices are now two buttons, "Add to bill" (owed) and "Add and record payment" (paid now), instead of a dropdown.

## D-96 Items go on the bill unpaid unless the guest pays now

Adding drinks or other items used to add them to the bill and record them as paid in one step, so the system counted money that was never received and let it be refunded. Now "Add to bill" (and the item categories on Record a payment) asks "Has the guest paid for it?", starting on "Not yet: add it to the bill". Unpaid items only raise the bill: no payment is recorded, the balance due goes up, check-out waits until it's paid, and refunds stay capped at money actually received. "Yes: they paid now" records the payment with its method as before. Add to bill is available on any confirmed, checked-in or checked-out stay, not only when the bill is settled. The item list is A to Z within each category. Refunds keep working as an allowance: the bill's balance doesn't change, and revenue is what was paid less what was refunded (D-94).

## D-95 New bookings start unpaid; Paying for by Extras category

The desk New booking form starts on "Not paid yet". Before, it started on Cash, and staff without the desk-payment permission saw only "Not paid yet" in the list while the form still sent Cash, so the booking was saved as paid in cash. The server now also refuses to mark a new booking paid for anyone without that permission. On Record a payment, "Paying for" lists the room bill and each Extras category that has items (Drinks, Toiletries, Other), and Item lists only that category's items, plus "Something else".

## D-94 Refunds come off revenue

Refunds whose money has gone back (sent through Paystack, or paid back by hand at the desk) now come off every money figure. The dashboard's daily rooms and rentals revenue and Reports › Rooms revenue by type take each refund off on the day it went out. Room charge, ADR and RevPAR take a booking's refunds off its room charge. Rentals hire takes off any refund beyond the deposit, since deposits were never hire. The day's cash-up on Payments shows a minus "Refunds" line per channel, so desk and online totals are what was kept. Requested, rejected and failed refunds don't count.

## D-93 Extras from a file

Extras › Upload from file takes a CSV or Excel (.xlsx) sheet with one item per row: Item, Type, Price (GHS), Stock and Running low at, where only Item is required and the header can sit under a title row. The browser reads the file (an .xlsx is unzipped with the built-in DecompressionStream, so no spreadsheet library is added) and shows what's new and what updates an item of the same name before anything is saved; old .xls files are refused with a note to save as .xlsx or CSV. For items already listed, the Stock column is either added as a delivery or replaces the count, and blank cells keep what's there. New items without a type are Drinks. The server re-checks every row, saves in one transaction, logs each stock change as a move and writes one audit entry. Needs the extras.edit permission.

## D-92 Create and check in, then take payment; newest bookings first

"Create and check in" no longer needs a payment method on the form. With "Not paid yet" the booking is created and a "Take payment to check in" window opens; confirming the payment checks the guest in in the same save. If the amount doesn't clear the bill, the payment is kept and the guest stays unchecked-in with what's still due, so D-87 holds. Choosing Cash, Mobile Money or POS on the form still pays and checks in at once. The bookings list is sorted by when each booking was made, newest first.

## D-91 Passwords only for refunds; refunds tied to permissions

Recording a payment, for bookings and rental orders, no longer asks for a password, as the desk does it many times a day. Issuing a booking or rental refund, approving a refund, and closing a rental return that sends the deposit back still ask. Refunds are allowed to Super Admins and to staff types marked "Can refund" in Users › Staff types (Supervisor by default); everyone else can only request one.

## D-90 Staff types

Staff are Super Admin or one of the staff types: Supervisor, Receptionist 1 and Receptionist 2 to start. Users › Staff types renames them (everyone holding a type moves with it), adds new ones and removes types nobody holds. Types are kept in the `staff.types` setting and refund rights in `staff.refunders`, so no migration is needed. The sidebar and the users list show the type as the person's role.

## D-89 Rental packs hidden

The owner asked to hide the Wedding, Funeral and Party packs on the rentals page for now. The section is behind a `SHOW_PACKS` switch in `rent-flow.tsx`, so it comes back by setting it to true. The footer's Pages list shows Policies in place of Venues, which is still on the rentals page.

## D-88 Extras: the hotel's own stock of drinks and toiletries

A new admin page, Extras (Front desk group), holds the items sold to staying guests: drinks, water, toothpaste, toothbrushes, body lotion and anything added later. Each item has a type (Drinks, Toiletries, Other), a price, the stock on hand and a "running low" level. Staff can view the page and record deliveries. Changing prices, adding or removing items and correcting a count (with a reason) needs Super Admin or the inventory grant. Every stock change is a move (sale, delivery, correction) with who made it, and sales show the booking. On Record a payment, "Drinks, water or other items" offers the priced items with what's left. Picking one and a quantity prices it on the server, adds it to the bill, takes it out of stock and records the payment in one step, and selling more than is left is refused. "Something else" keeps the typed description and amount. Migration 0021 adds the tables and starts the list with Bottled water, Toothpaste, Toothbrush and Body lotion, with no price or stock until they're set.

## D-87 Payment before check-in

A guest is checked in only once the booking is fully paid. The Check in button appears only when nothing is due, and the server refuses a check-in while money is owed, so a web booking marked "pay at the hotel" has its payment recorded first. "Create and check in" on the desk form shows only when a payment method is chosen, not "Not paid yet" (changed by D-92).

## D-86 References and drinks on Record a payment

Record a payment has a "Paying for" choice and a note. "The room bill" pays the balance as before, with an optional reference. "Drinks, water or other items" asks what was bought ("2 bottles of water"), adds it to the bill as a staff charge and records its payment in the same step, so the balance stays right. A booking whose bill is settled shows a "Drinks & items" action for this. The note is stored on the payment (migration 0020) and shows next to the method in Payments and its export.

## D-85 Fewer Workers KV writes

Cloudflare blocked Workers KV writes on 26 December after the free 1,000 a day ran out (1,182 that day). Each time a cached page refreshes, the Worker writes it to KV. The home, rooms, gallery, contact and policies pages refreshed every 5 minutes, and every admin action expired the "free tonight" badges, so the room pages re-rendered after content and settings edits too. Now the pages and the badge data refresh every 6 hours. Only booking and room actions expire the badges, and content edits still purge by tag at once. A hold that lapses without being released can show a type as sold out for up to 6 hours. The booking page always checks live (D-60).

## D-84 Desk payments: Cash, Mobile Money or POS

The desk takes three methods: Cash, Mobile Money (any network) and POS. Mobile Money asks for the transaction ID from the confirmation message. POS asks for the reference on the POS slip. The per-network names (MTN MoMo, Telecel Cash, AirtelTigo Money) stay for online Paystack payments and older records. Migration 0019 adds the `momo` method. Online payments are verified with Paystack (signed webhook plus a server-side transaction check). Desk payments are checked by daily reconciliation of the payments report against the MoMo merchant statement, the POS settlement and the cash drawer.

## D-83 The receipt wordmark

"Hotel A-Wise" at the top of PDF receipts and invoices is set in Arial Rounded MT Bold, like the site's wordmark (D-67). The font is named in the PDF but not embedded, because its licence doesn't allow that. Readers that have the font use it, and the rest show a bold sans with the same spacing.

## D-82 Create and check in, in one click

The desk's New booking form has a "Create and check in" button next to "Create booking" when the arrival is today and the user may check guests in. It saves the booking and checks the guest in together: if the check-in is refused, the booking isn't saved either. The Guests list goes up to the room type's own limit.

## D-81 Guest limits that let the extra-guest fee apply

The GHS 50 a night extra-guest fee (D-65) only applies above the guests a room's price covers, but every room's most guests equalled that number, so it never applied. Standard (GHS 150) stays strictly 2 guests. Twin (the double room) covers 4 and takes up to 6. Every other room, Standard Plus and new types included, covers 2 and takes up to 4. Each extra guest is added automatically at checkout, on the room page and at the desk. Migration 0018 sets these where the old limits are still stored; both numbers stay editable per room type in Rooms & rates.

## D-80 Exact check-in and check-out times

The front desk's Check in and Check out actions record the exact time (`bookings.checked_in_at`, `checked_out_at`, migration 0017); Undo check-in clears it. The booking details show them in Accra time, and the bookings export has both columns. Content › Photos no longer lists the retired "Venues page" photos (venue photos are set in Venues & enquiries › Venues); migration 0017 moves a photo that was put there to the home page's Venues banner and to that venue's own photo, where either still has the original.

## D-79 hotelawise.com is the site's address

The production Worker is served on hotelawise.com and www.hotelawise.com (Workers custom domains, declared in `wrangler.jsonc`), and `APP_URL` is https://hotelawise.com, so sign-in, emails, payment return links, the sitemap and robots.txt use it. Pages on www or the old workers.dev address redirect permanently to the same path on hotelawise.com. `/api/` is not redirected on any host, so the Paystack webhook keeps working at its workers.dev URL until it is changed in the Paystack dashboard.

## D-78 Rate rules: a stay-length range and several room types

Any rate rule (set dates, weekends or long stays) can be limited to a stay length: a shortest and a longest stay, each entered in nights, weeks or months (a month counts as 30 nights), such as 7 nights to 1 month. Blank means no limit; a long-stay rule still needs a shortest stay of 2 nights or more. The longest stay is a new `rate_rules.max_nights` column (migration 0016). A rule can cover any number of room types: "Which rooms?" lets you pick several (the styled dropdown gained a pick-several mode), and "All rooms" clears the rest. Migration 0016 also puts the Plus tiers' names back in Title Case wherever they are stored as "Standard plus" or "Executive plus".

## D-77 Policy documents

Staff upload policy documents (PDF or Word, up to 10 MB) in Content › Policies: title, an optional short description, show/hide, reorder, replace the file, delete. Guests find them at /policies, linked in the footer, the sitemap and the admin's page list. PDFs open in the browser; Word files download. Each file is stored base64-encoded in a new `policy_documents` table (migration 0015), so it needs no extra storage service and stays on the free plans; the type is checked by extension and by the file's first bytes. Uploads go through a server action, whose body limit is raised to 12 MB.

## D-76 Tiers have their own details, in the same form as every room type

Standard Plus, Executive Plus and any new tier are edited and added with the same two-step form as every other room type: Details (name, short code, beds, sleeps, guests the price covers, bathroom, best for; a tier also has a short line under its name), then Amenities & price. A tier's details are stored on its rate variant (new nullable columns on `rate_variants`); a base variant's stay on its room type. Migration 0014 copies each existing tier's details from its type, so nothing changes until they are edited. Picking "A tier of …" in Add a room type fills the details from that type, to change. Guest limits and the extra-guest fee at checkout, on the room page and at the front desk follow the tier booked. The room page lists amenities a tier has beyond its type's under "{Tier} also has". Photos still come from the type.

## D-75 Titles in Title Case (replaces D-73's sentence case)

The owner wants every word of a title capitalised, as in "Rooms & Rates". Headings on the website and in the admin (page, section, table, form and modal titles), the admin's sidebar items, tabs and board lanes are shown in Title Case by one style rule (`text-transform: capitalize` on h1–h3 and `.aw-title`), so names an admin types follow it too without being changed in the database. FAQ questions are sentences and keep their case. Migration 0013 puts back the names 0012 lowered (Standard Plus, Executive Plus, Shops' Compound, Top Floor Conference Room, Events Hall, Summer Hut) where 0012's names are still stored. The styled scrollbar from D-73 stays.

## D-74 Add a room: existing rooms in the list, a link to create one; "Not available"

Add a room's Room dropdown lists only rooms already in the system (removed ones to bring back, rooms of other types to move here). "Create a new room instead", a link under the fields, swaps it for a number field, and "Pick an existing room instead" swaps back; with no existing rooms to pick, the form starts on a new room. Rooms & rates hands the room types and removed rooms straight to these forms, so the Room type dropdown is filled as soon as the form opens. The room status "Out of order" is shown as "Not available" (stored as `out_of_order`, unchanged); like Maintenance, it takes the room off sale.

## D-73 Sentence-case titles and a styled scrollbar

Titles use sentence case: only the first letter is a capital, plus names that are always capitalised (Executive, VIP, Accra, Telecel Cash). Standard Plus and Executive Plus become Standard plus and Executive plus; the venues become Shops' compound, Top floor conference room and Events hall; Summer Hut becomes Summer hut. Migration 0012 renames them in the database, but only where the old name is still stored exactly, so a name an admin has since changed is left alone. New names an admin types are kept as typed. The page scrollbar is slim and rounded in the brand navy (light on the admin's dark mode); carousels and the room comparison table keep theirs hidden.

## D-72 Add a room picks from existing rooms first

Rooms & rates › Add room has a Room dropdown listing the rooms already in the system: removed rooms (bring it back) and rooms of other types (move it here, which changes its type, as long as it has no guest or upcoming stays). "+ Create a new room", last in the list, shows a field for the new number. With no existing rooms to offer, the form goes straight to a new room.

## D-71 Check-in can be any time

Settings › Stay & services and Rooms & rates › Policies pick check-in and check-out times from a dropdown (every half hour) instead of typing them. Check-in also offers "Any time (24 hours)", stored as `anytime`. Then the confirmation email says "Check in any time, check-out by 12 noon.", the day-before reminder says "Check in any time", and the site's structured data gives 00:00. Cancellation terms still count from 2pm on the check-in day, so choosing "any time" doesn't change anyone's refund window.

## D-70 Admins add, edit and remove venues

Venues & enquiries has a Venues tab, run like Rental inventory: each venue has a name, short label, description, photo, fewest and most guests, and hire per day (which starts the quote; 0 means priced case by case). Values in the table open the form on that field. A venue nobody has enquired about is deleted; one with past enquiries is retired (off the website, kept on those enquiries); one with open enquiries can't be removed until they're finished or closed. The home page and the rentals page list whatever venues exist. Migration 0011 adds `venues.retired`, renames the event compound to Shops' Compound and the conference room to Top Floor Conference Room, and adds an Events Hall (up to 200 guests, priced case by case, until the owner sets its details). Venue text moved out of Content into this tab.

## D-69 Click a value in a table to edit it; item photos in the form; readable inactive tabs

In admin tables, values that can be edited are underlined with dots. Clicking one opens the edit form already on that field's step with the cursor in it: in Rental inventory the name, price, deposit and units owned; in Rooms & rates a room type's name, sleeps, beds and price (room numbers open the rooms manager), a rate rule's dates, rooms and price change, and a promo code's discount, end date and rooms. Clicking elsewhere on the row still opens the whole form. The Add and Edit item form has a Photo field, so a photo can go on with a new item instead of only from the table thumbnail afterwards. On the home page, the inactive booking-bar tab ("Rent for an event" or "Stay") is a solid muted navy instead of 60% faded, and unhovered "What's here" cards fade less, so their text meets WCAG AA contrast (4.5:1).

## D-68 Every admin list can be exported

Each admin page that shows a list has an Export button (CSV or Excel), for anyone with the "download exports" permission: customers, rental orders, rental inventory (with today's free stock), venue enquiries, inbox messages, the team in Users & permissions, and in Rooms & rates whichever of room types, rate rules, promo codes or blocked dates is open. Bookings, payments, reports, newsletter subscribers and the audit log already had one. Exports use the same download helper as before, so each is audit-logged and protected against spreadsheet formula injection. Room status, permissions, sign-in history, content and settings have no export: they are screens of settings, not records.

## D-67 Contact details, title font and short codes

The hotel is at No. 5 Wisepak Lane (it said No. 1), and awiseltd@yahoo.com is its official email, including as the reply-to on outgoing email. Migration 0010 updates the stored settings and content. Titles stay in Cormorant Garamond. Only the "Hotel A-Wise" and "A-Wise Admin" wordmarks use Arial Rounded MT Bold (`--font-wordmark`). It is a licensed font that can't be hosted for free, so visitors whose devices don't have it (Macs and Office installs do) get Nunito Bold, the closest free rounded face, served by the site. Admins can edit each room type's short code (TWN, STD+, …) in Rooms & rates.

## D-66 Admins add and remove room types and manage each type's rooms

Rooms & rates › Room types has "Add room type": a new type with its own beds, guest limits and amenities, or a tier of an existing type (like Standard Plus under Standard) with its own name, short code and price. Tiers are listed right under their base type. Each row has a rooms button (add a number, move a room to another type, remove it) and a remove button. A type can only be removed once its rooms are moved or removed and its tiers are gone. One that past bookings point at is retired (hidden everywhere, history intact), otherwise it is deleted. Room type codes are no longer a fixed list in the code. Admin tables sort by clicking a column header, and the step numbers at the top of multi-step forms go back to earlier steps or on to the next.
