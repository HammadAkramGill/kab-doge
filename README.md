# Kab Doge?

Monthly fee collection for small businesses in Pakistan: tuitions, gyms, school vans, milk walas and internet providers.
The owner sees who has paid, sends WhatsApp reminders with a bill link, and customers pay and say "I've paid" from that link, with no app or login.

**Try it:** [kabdoge.vercel.app/demo](https://kabdoge.vercel.app/demo). No sign-up; each visitor gets a private copy that resets in 24 hours.

## Try the judge flow (about 2 minutes)

1. Open **Try the demo** and pick a business type. Home opens with 6 months of sample data.
2. On Home, tap **Remind** and send a reminder to a late customer. WhatsApp opens with the message and the bill link; in the demo you can pick any chat, or scan the QR code shown next to it.
3. Open the bill link on your phone, tap **I've paid**, choose a method and upload any screenshot.
4. Back on the laptop the claim appears within seconds. Open **To verify** and tap **Confirm paid**. Home's totals update.

## Five business types

Each type has its own words, fields and billing rules.

| Type | Customers are | How billing works |
|---|---|---|
| Tuition | Students | Monthly fee, optional admission fee, vacation dates charged none, half or full |
| Gym | Members | Monthly, quarterly or annual plans; each member renews on their own date |
| School van | Students | Monthly van fee by route, with vacation dates |
| Milk | Households | A daily khata: quantity × rate, totalled on the 1st, with a "Today's round" screen |
| Internet (ISP) | Subscribers | Packages billed in advance, on one date for everyone or each subscriber's own date; expiry and suspension |

## Features

- Home: collected vs target, 6-month bars, what needs you today, live activity.
- Bills for every customer each month, created automatically.
- Paid, Due, Late, Partial and Verify states.
- WhatsApp reminders one customer at a time, with editable message templates per type in Roman Urdu or English.
- A public bill page for every customer: payment methods, QR, "I've paid" with a screenshot, and a bill image to save or share.
- Verifying payment claims: confirm or mark "Not received", with Undo.
- Partial payments, advance credit, discounts, one-time charges and named collectors.
- Reversing a payment later, kept in the history.
- Import customers from Excel or CSV with a per-type template and row-by-row errors.
- Collections report and CSV export.
- Notifications with live updates.
- Privacy and terms pages; download or delete all your data; payment screenshots auto-deleted after 30 days.
- Works on a phone and a laptop, and can be added to the Home Screen.

## Tech

- Next.js 16 (App Router) and TypeScript
- Tailwind CSS v4, Inter, lucide-react icons
- Supabase: Postgres with row-level security, auth, storage and realtime
- Hosted on Vercel

The database is described in [supabase/schema.md](supabase/schema.md); the SQL files next to it set up functions and policies.

## Run it locally

```bash
npm install
npm run dev
```

It needs a Supabase project. Put its URL and anon key in `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run the SQL files in `supabase/`.

## How it was built

Built for the Banao Express 72-hour buildathon, one small commit per working feature. The full story is in the [commit history](https://github.com/HammadAkramGill/kab-doge/commits/main).

## Screenshots

Screenshots go in [docs/screens/](docs/screens/).

<!-- ![Home](docs/screens/home.png) ![Bill page](docs/screens/bill-page.png) -->

---

Built by Hammad Akram Gill · HAG LABS · haglabsofficial@gmail.com
