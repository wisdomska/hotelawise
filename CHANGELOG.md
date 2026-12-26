# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Dashboard: date filter (Today to Last month), Gross revenue, Refunds made and Net revenue cards, and Outstanding payments counting every unpaid balance; Add to bill has separate “Add to bill” and “Add and record payment” buttons (D-97).
- Add to bill: items the guest hasn’t paid for go on the bill as owed instead of being recorded as paid; items list A to Z (D-96).
- New desk bookings start as “Not paid yet” and are never saved as paid unless a payment method is chosen; Record a payment picks an Extras category, then an item in it (D-95).
- Refunds now come off revenue on the dashboard, in Reports and in the day’s cash-up (D-94).
- Extras: upload items from a CSV or Excel file, with a preview of what’s new and what changes, alongside adding them one by one (D-93).
- “Create and check in” works with “Not paid yet”: the payment window opens next and the guest is checked in once it’s paid; the bookings list shows the newest booking first (D-92).
- Recording a payment no longer asks for a password; refunds still do, and only Super Admins and refund-enabled staff types (Supervisor) can refund (D-91).
- Staff types: Supervisor, Receptionist 1 and Receptionist 2, renamed and added in Users › Staff types (D-90).
- Extras: stock of drinks, water and toiletries with deliveries, count corrections and a log; pick an item on Record a payment to bill it and take it out of stock (D-88).
- Record a payment: add a reference, or record drinks, water and other items, which go on the bill and are paid at once (D-86).
- Guests can only be checked in once their booking is paid (D-87).
- Desk New booking: “Create and check in” saves a walk-in and checks them in with one click (D-82).
- Desk payments are Cash, Mobile Money or POS; POS asks for the slip reference (D-84).
- PDF receipts and invoices show “Hotel A-Wise” in the site’s wordmark font (D-83).
- Cached pages refresh every 6 hours instead of every 5 minutes, keeping Workers KV writes within the free plan (D-85).
- Extra guests: rooms other than Standard take up to 2 more guests (Twin above 4) at GHS 50 per person per night, added automatically; Standard stays at 2 (D-81).
- Bookings record the exact check-in and check-out times, shown in the booking details and the export (D-80).
- The site is live at hotelawise.com; www and the old workers.dev address redirect there (D-79).
- Rate rules: set a shortest and longest stay (in nights, weeks or months, such as 7 nights to 1 month), and apply a rule to several room types at once (D-78).
- Policy documents: upload PDFs or Word files in Content › Policies; guests open them from the new Policies page, linked in the footer (D-77).
- Admin: Standard Plus, Executive Plus and new tiers have their own beds, guests, bathroom and amenities, edited and added in the same two-step form as every room type (D-76).
- A slim, rounded scrollbar in the brand navy across the site and admin (D-73).
- The check-in and check-out time pickers use the site's own styled dropdown, like every other dropdown (D-73).
- Admin: Add a room picks from rooms already in the system (removed ones to bring back, or one to move from another type), or creates a new room (D-72).
- Admin: Venues & enquiries › Venues adds, edits (with photo and hire price) and removes venues; the venues are now Shops' Compound, Top Floor Conference Room and Events Hall (D-70).
- Settings: check-in and check-out are picked from a dropdown, and check-in can be "any time" (D-71).
- Admin: click a value in a table (stock, price, beds, dates…) to open the edit form on that field; add a photo while adding or editing a rental item; the home booking bar's inactive tab is easier to read (D-69).
- Admin: Export (CSV or Excel) on customers, rental orders, inventory, venue enquiries, inbox, the team, and the Rooms & rates lists (D-68).
- Admin: add and remove room types and tiers, manage each type's rooms, sort tables by column, and click step numbers to move through forms (D-66).
- Address is No. 5 Wisepak Lane, the official email is awiseltd@yahoo.com, the wordmark uses Arial Rounded MT Bold, and room type short codes are editable (D-67).
- Rooms: Double is now Twin (TWN); a Standard Plus tier (GHS 200) is ready for rooms; guests above what a room's price covers pay GHS 50 each per night (D-64, D-65).
- Booking: after picking a room type, guests pick their room number from the free ones; it shows on the confirmation, messages and Manage booking (D-63).
- Admin: Users & permissions can remove a person, so their email can be invited again; past records keep their name (D-62).

### Changed

- Rooms: Add a room lists existing rooms, with a "Create a new room instead" link; the Room type dropdown is filled straight away; "Out of order" is now "Not available" (D-74).
- Titles are in Title Case across the website and admin, as in "Rooms & Rates" (D-75).
- Pages load much less third-party code: the bot check loads when a form is first used instead of on every page (2–6 MB per page), and the home page map loads as it scrolls into view (about 2 MB) (D-60).
- The site's data and "sold out tonight" caches refresh less often, since every change already refreshes them at once, so the database sleeps more (D-60).
- CI's browser tests run two at a time again and builds reuse their cache (D-60).
- Home: the booking bar sits across the bottom edge of the hero, half over the photo, so more of the photo shows.
- Turnstile runs invisibly; no "Verify you are human" box appears anywhere.
- Admin: the top search reads "Search" on small screens; New booking no longer asks for a password.
- The home title sits on two balanced lines in title case, with real spaces between words for screen readers.
- Page intros and captions always sit beneath their headings (rooms, gallery, rentals, venues, booking).
- A branded error page replaces Next.js's default; a tab left open across a deploy reloads itself.
- Releases are tagged and published by a workflow when the version changes on main.
- Venues moved onto the rentals page ("Rentals & venues"); `/venues` redirects to `/rent#venues`.
- Tablecloth and Chair cover are no longer for rent.
- Booking, rental and admin steppers are numbered circles joined by a line, with ticks on finished steps.
- Stock tags share one colour; low stock says "Only N left" instead of turning a deeper yellow.
- The home rentals section is a swipeable carousel on phones and tablets, like the rooms strip.
- Phone numbers print without spaces everywhere.
- Contact details on the contact page read as a classic directory, with directions to the hotel.
- Footer page links underline on hover, like the header's.
- The rooms table is headed "Side by side comparison"; the hero's "View rooms" button is gone.
- More breathing room inside the header pill and the rentals date bar; the manage-booking lookup is centred.

- The site no longer shows how many rooms or rental items are left; it only says when something is sold out or all booked (D-55).
- Badges on photos are solid navy with white text, readable on any photo.

- CI and every deploy check that the fonts on the page match the CSS it loads, including on the live site after each deploy (D-56).

- Deploy secrets are repository secrets and CI is trimmed, so the repository can be private on GitHub Free (D-57, D-58).

### Fixed

- Every page, the admin included, crashed with Cloudflare error 1101 for any browser that had a cookie: the 24 November adapter update broke cookie parsing. The adapter is pinned back and CI now checks the built Worker with a cookie (D-61).

- The scheduled job ran every 15 minutes and kept the Neon database awake, using up its free monthly compute; it now runs at 02:00, 07:00 and 10:00 (D-59).
- Admin edits (photos, copy, prices) show on the site for the very next visitor, not minutes later.
- The rentals page no longer returns an error right after a deploy or an admin edit.

- Serif headings and mono labels showed in the sans font on the live sites: the error page's font import gave the fonts a second set of class names that the CSS used instead.

### Security

- Dependency updates (21 packages, minor and patch): newer wrangler clears the build tools' undici advisories; the audit goes from 19 to 3 (moderate, build tools only). GitHub Actions moved to current versions (checkout, setup-node and upload-artifact v7, github-script v9, pnpm/action-setup v6), off the deprecated Node 20 runtime.
- Next.js 16.4.3 → 16.4.6, which fixes seven moderate advisories (cache disclosure and poisoning, image-optimizer SVG bypass, response injection, cookie exposure).

## [1.0.0] - 2026-10-27

First production release, live at https://hotelawise.wisdomska.workers.dev.

### Added

- Public site: home, rooms and room pages, gallery, contact, 404, sitemap and structured data.
- Room booking: live availability, 15-minute holds, promo codes, pay in full, deposit or at the hotel; Paystack MoMo and card; confirmation page with calendar file.
- Manage my booking: sign in with a texted or emailed code, change dates or cancel under the 48-hour terms.
- Rentals: reserve and collect, live stock per date range, packs with discounts, pay online or at pickup.
- Venue enquiries for the event compound and conference room.
- Admin foundations: sign-in with optional two-step, roles and permissions, audit log.
- Rate limits stored in Postgres and Turnstile on public forms. The preview is open but never indexed.
- CI: lint, format, typecheck, unit and integration tests with a 90% coverage gate, Playwright e2e with axe and visual checks, and a Worker size check.
- Admin: all 14 screens on real data: dashboard, room bookings (list and drag-to-move calendar), rooms & rates (room board, room types, rate rules, promo codes, blocked dates, policies, add/retype/remove rooms), rental orders, inventory with photo uploads, venues pipeline and quotes, payments and refunds, customers, inbox, content, settings, reports, users & permissions, audit log, my account.
- Desk work: walk-in and phone bookings, check-in and check-out, payments at the desk, refunds and approvals, return checklists with deposit deductions.
- Scheduled jobs: day-before reminders (check-in, pickup, return), release of unpaid pay-at-pickup orders at 10:00, nightly housekeeping.
- Guest messages for desk bookings and every rental step; PDF receipts and invoices for guests and staff; Excel and CSV exports.
- Admin dark theme in night navy (a darker take on the brand blue) instead of neutral grey.
- Accessibility: skip links, focus kept inside dialogs, drawers and search and returned on close; axe, keyboard, reflow and text-spacing tests across the site and every admin screen in both themes.

### Security

- Content-Security-Policy with per-request nonces on the admin and checkout; HSTS, no framing.
- Money and account actions always re-ask for the password, with an attempt limit.
- Public forms can no longer change an existing customer's email (it could have redirected manage-booking codes).
- Refunds lock the booking or order, so concurrent refunds can't exceed what was paid.
- The admin idle sign-out is enforced on the server.

### Fixed

- On the deployed site, pages inside route groups didn't load their scripts in some browsers (redirect loop on bracketed paths).
- Tooltips stay inside the window everywhere; collapsed-sidebar tooltips open to the right.
- Cron jobs now run inside the app, so they can reach the database and settings.
- Text-field outlines meet 3:1 contrast (WCAG 1.4.11) on the site and the admin.
- Screen-reader names now start with the visible label (sidebar, room board, calendar bars, photo cells; WCAG 2.5.3).
- Overlapping calendar bars stay readable; hidden table headers no longer widen the page on phones.
- Workers renamed `hotelawise` and `hotelawise-preview`; one Cron Trigger per Worker to fit the free plan.
- Public site: the home hero fills the screen with its content on the bottom edge; the rooms strip is a
  carousel on phones; room filters fold behind a Filters button on phones; the comparison table shows
  it scrolls without a scrollbar; headings run the full width; the floating "Book a room" is phone-only.
- Admin: text fields and dropdowns share one 40px height; table rows centre their content; FAQ,
  testimonial and gallery reordering shows at once; gallery Live/Hidden tags read on any photo; the
  calendars jump to any month and year.
