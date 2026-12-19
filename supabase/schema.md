# Database schema

Supabase (Postgres). Four tables, one RPC function, one storage bucket.

## Access rules

- **RLS is on for every table.** An owner can only see rows that belong to their own business (`businesses.owner_id = auth.uid()`).
- **Public parent page:** anonymous visitors never read the tables directly. They go through `public_bill(t)` (see [Functions](#functions)).

## Tables

### businesses

| column     | type        | default           |
|------------|-------------|-------------------|
| id         | uuid        | gen_random_uuid() |
| owner_id   | uuid        | auth.uid()        |
| name       | text        |                   |
| type       | text        |                   |
| whatsapp   | text        |                   |
| language   | text        | 'en'              |
| due_day    | integer     | 5                 |
| reminder_text | text     |                   |
| show_qr    | boolean     |                   |
| created_at | timestamptz | now()             |
| is_demo         | boolean     | false             |
| demo_created_at | timestamptz |                   |

- **`is_demo`** marks a business made from `/demo`: an anonymous sign-in with sample customers, bills, payments and activity (see `src/lib/demo-seed.ts` and [demo.sql](demo.sql)). `demo_created_at` is when it was made; [demo_cleanup.sql](demo_cleanup.sql) deletes demos older than 24 hours.
- **`reminder_text`** is no longer used: an old reminder is moved to `settings.templates.due` the first time Settings opens, and this column is set to null.
- **`show_qr`**: show the payment QR on the public bill page.

- **`settings`** (jsonb, default `{}`): per-type options. `unit` (`litre`/`kg`), `milk_rate`, `delivery` (`morning`/`evening`/`both`) for milk; `vacations` for tuitions and school vans: a list of breaks `[{ name, start, end }]` (dates `YYYY-MM-DD`, both days included), with `vacation_charge` `none` (only school days are charged: fee × school days / days in the month, to the nearest Rs 10; a month that's all vacation gets no bill), `half` (vacation days count at 50%) or `full` (breaks don't change the bill). Older businesses had `{ months: [6, 7], mode }`; it's read as date ranges and saved in the new shape the first time Settings opens. A customer with `details.vacation_full = true` is always charged the full fee; `admission_fee` for tuition; `collectors` (names) for everyone; `grace_days` (0–15, default 3) for gyms and ISPs: days after expiry before someone shows as Suspended. ISPs also have `billing_cycle`: `fixed` (one date for everyone, `billing_day` 1–28, default 1, copied into `due_day`; each bill covers day `billing_day` of its month to the day before it next month and is made 5 days before that date) or `anniversary` (each subscriber renews the day after their `paid_until`, and the bill is made 5 days before `paid_until`). `templates`: the owner's WhatsApp wording by purpose (`due`, `late`, `expiry`, `receipt`, `welcome`, `rejected`); a purpose that isn't there uses the app's default for the type. `template_lang` (`ur` Roman Urdu, the default, or `en`) picks the language of those defaults.
- **Vacation bills** keep the sum in `bills.breakdown`: `school_days`, `vacation_days`, `vacation_charge`, `vacation_name` and `vacation_fee` (the fee after the break, before discount and charges), shown on the bill as e.g. "June: 20 school days + 10 vacation days (no fee) = Rs 4,000".
- **`type`** is `tuition`, `gym`, `school_van`, `milk`, `isp` or `other`. Labels, fields and billing per type live in `src/lib/business-types.ts`.

### customers

| column      | type        | default           |
|-------------|-------------|-------------------|
| id          | uuid        | gen_random_uuid() |
| business_id | uuid        |                   |
| name        | text        |                   |
| phone       | text        |                   |
| note        | text        |                   |
| monthly_fee | integer     |                   |
| active      | boolean     | true              |
| bill_from   | date        |                   |
| created_at  | timestamptz | now()             |

- **`bill_from`** is the first month to bill (first day of the month). Monthly bills are only made for months on or after it; `null` = every month. "Start billing: Next month" sets it to next month.

New columns (business_types_and_extras.sql):

| column     | type         | default |
|------------|--------------|---------|
| plan_id    | uuid → plans |         |
| details    | jsonb        | `{}`    |
| paid_until | date         |         |
| daily_qty  | numeric(6,2) |         |
| rate       | integer      |         |
| discount   | integer      | 0       |
| credit     | integer      | 0       |
| suspended  | boolean      | false   |

- **`name`** is the student, member, household or subscriber. **`phone`** stays the WhatsApp number (the parent's for tuition and vans).
- **`details`**: the type's extra fields, e.g. `parent`, `grade`, `subjects`, `batch` (tuition); `join_date`, `addons: [{ name, price }]` (gym); `school`, `route`, `pickup_point`, `pickup_time`, `shift`, `trip` (van); `address`, `delivery` (milk); `connection_id`, `area`, `address`, `onu`, `connection_date` (ISP). `first_charges: [{ label, amount }]` holds a one-time charge (Installation charges, Admission fee) until the customer's first bill is made; it then moves to that bill's `extras`.
- **`plan_id`** (gym, ISP): the plan or package. **`paid_until`**: last day the membership or connection is paid for.
- **`daily_qty`** and **`rate`** (milk): the usual daily quantity and the price per unit (empty = the business rate).
- **`discount`**: rupees off every new bill. **`credit`**: advance paid; new bills use it first. **`suspended`**: set by hand (gym, ISP).
- **`monthly_fee`** is the usual amount of one bill: the fee (tuition, van), the plan price plus add-ons (gym, ISP), or an estimate (milk).

### bills

| column      | type        | default                                                       |
|-------------|-------------|---------------------------------------------------------------|
| id          | uuid        | gen_random_uuid()                                             |
| business_id | uuid        |                                                               |
| customer_id | uuid        |                                                               |
| month       | date        | (first day of the month)                                      |
| amount      | integer     |                                                               |
| status      | text        | 'pending'                                                     |
| paid_at     | timestamptz |                                                               |
| paid_via    | text        |                                                               |
| reminded_at | timestamptz |                                                               |
| reversed_at | timestamptz |                                                               |
| claimed_at  | timestamptz |                                                               |
| claim_via   | text        |                                                               |
| claim_ref   | text        |                                                               |
| claim_note  | text        |                                                               |
| claim_proof | text        |                                                               |
| claim_rejected_at | timestamptz |                                                         |
| claim_checked_at | timestamptz |                                                          |
| token       | text        | substr(md5(random()::text \|\| clock_timestamp()::text), 1, 10) |
| created_at  | timestamptz | now()                                                         |

- **Unique `(customer_id, month)`:** one bill per customer per month.
- **`status`** is `'pending'` or `'paid'`.
- **Verify, Due and Late are not stored.** They are worked out:
  - `pending` with `claimed_at` set and `claim_rejected_at` null → **Verify**: the parent said "I've paid" and the owner hasn't checked yet. This comes before Due and Late.
  - due date = the **later** of day `businesses.due_day` of `bills.month`, and 7 days after `bills.created_at` (so a customer added late in the month isn't Late straight away)
  - `paid` → **Paid**
  - `pending`, today past the due date → **Late**
  - `pending`, otherwise → **Due**
- **Payment claims** (`claim_*`): the parent's "I've paid" on `/b/[token]`, written by `claim_payment()`. `claim_via` is `cash`, `easypaisa`, `jazzcash` or `bank`; `claim_ref` is no longer asked for (the app sends null); `claim_note` a note; `claim_proof` the screenshot's path in the `proofs` bucket (`<token>/<timestamp>.<ext>`), required by the app unless the method is cash. The owner then either confirms (`status` → `paid`, `paid_at` = `claimed_at`, `paid_via` = `claim_via`) or answers "Not received" (`claim_rejected_at` = now). A new claim clears `claim_rejected_at`. Mark paid and Reverse payment close a claim too, but keep `claim_proof` so the file can still be cleaned up.
- **`claim_checked_at`** is set by a trigger when an open claim with a screenshot gets confirmed, rejected or otherwise closed, and cleared if it reopens. Screenshots are deleted 30 days after it by `cleanup_old_proofs()` ([cleanup_proofs.sql](cleanup_proofs.sql)): daily through pg_cron, or once a day from the owner app if pg_cron isn't available.
- **`reversed_at`** is set by "Reverse payment", for a payment marked by mistake after the 5-second Undo has gone. The bill goes back to `pending` with `paid_at` and `paid_via` cleared, and `reversed_at` records when. Just now shows it as "Reversed". It stays set if the bill is paid again later.
- **`token`** is a random 10-character id used for the public parent page `/b/[token]`.

New columns (business_types_and_extras.sql):

| column      | type  | default |
|-------------|-------|---------|
| period_end  | date  |         |
| breakdown   | jsonb |         |
| paid_amount | integer | 0     |
| discount    | integer | 0     |
| extras      | jsonb |         |

- **`amount` is the bill's total due**: `breakdown.base` + extras − `discount` − credit used, never below 0. Totals everywhere add up `amount`.
- **`breakdown`**: how the total was made: `base`, `credit_used`, `plan`, `period_months`, `vacation` (`"half"`), `opening_balance`, and for milk `qty_total`, `unit`, `rate`, `days`, `skipped_days`, `final` (false while the month is still running).
- **`extras`**: one-time charges, `[{ label, amount }]` (Installation, Admission fee, Late fee).
- **`paid_amount`**: the sum of the bill's payments that aren't reversed. `status` is `paid` once `paid_amount >= amount`; between 0 and `amount` the app shows **Partial**. Old paid bills without payment rows count as fully paid.
- **A running milk khata** (`breakdown.final` is false) stays `pending` even when it's paid, so deliveries keep adding to it. `paid_at` is when it was last paid in full, and until the 1st the app shows **Paid so far**. `paid_amount` may be more than `amount`. On the 1st the rest becomes a normal due bill, and money left over goes to `customers.credit`.
- **`period_end`** (gym, ISP): the last day this bill pays for.

### payment_methods

| column      | type        | default           |
|-------------|-------------|-------------------|
| id          | uuid        | gen_random_uuid() |
| business_id | uuid        |                   |
| kind        | text        |                   |
| title       | text        |                   |
| number      | text        |                   |
| is_default  | boolean     | false             |
| qr_url      | text        |                   |
| created_at  | timestamptz | now()             |

- **`kind`** is `easypaisa`, `jazzcash`, `bank` or `cash`. `qr` marks a row that only holds an uploaded QR (made when a QR is uploaded before any method exists); it isn't listed as a method.
- **One default per business.** The payment QR is stored in the default method's `qr_url`, at `qr/<business_id>/<timestamp>.<ext>` in storage.

### activity

One row per event, for the notifications page, the bell and Home's "Just now". Owner RLS like the other tables; realtime is on for inserts.

| column      | type        | default           |
|-------------|-------------|-------------------|
| id          | uuid        | gen_random_uuid() |
| business_id | uuid        |                   |
| bill_id     | uuid        |                   |
| customer_id | uuid        |                   |
| kind        | text        |                   |
| title       | text        |                   |
| amount      | integer     |                   |
| meta        | jsonb       |                   |
| read_at     | timestamptz |                   |
| created_at  | timestamptz | now()             |

- **`kind`** is one of `claimed`, `paid`, `verified`, `rejected`, `reminded`, `reversed`, `customer_added`, `customer_edited`, `customer_stopped`, `customer_deleted`.
- **`title`** is the customer's name, copied, so the row still reads right after the customer is renamed or deleted. **`amount`** is the bill amount (the monthly fee for customer events).
- **`meta`** holds extra detail, e.g. `{ "via": "easypaisa" }` for paid, verified, rejected and reversed.
- **Who writes it:** `claimed` rows come from `claim_payment` itself. Every other kind is written by the owner app, right after the action succeeds (`logActivity` in `src/lib/activity.ts`). `bill_id` and `customer_id` are null for `customer_deleted`. If claims stop appearing in the bell, the older `claim_payment` from payment_claims.sql has replaced this one: run [claim_activity_fix.sql](claim_activity_fix.sql).
- **`read_at`** is null until the owner opens or clears it; the bell counts unread rows.
- Definition: [activity.sql](activity.sql).
- The app logs each event once: a second identical kind for the same bill within 10 seconds is skipped. [dedupe_activity.sql](dedupe_activity.sql) removes such duplicates logged before that.

### plans

Gym memberships, ISP packages. Owner-only RLS.

| column        | type        | default           |
|---------------|-------------|-------------------|
| id            | uuid        | gen_random_uuid() |
| business_id   | uuid        |                   |
| name          | text        |                   |
| price         | integer     |                   |
| period_months | integer     | 1                 |
| meta          | jsonb       | `{}`              |
| active        | boolean     | true              |
| sort          | integer     | 0                 |
| created_at    | timestamptz | now()             |

- **`price`** is for one period of `period_months` months. **`meta`**: e.g. `{ "speed_mbps": 10 }` (ISP). Inactive plans stay on existing customers but can't be picked for new ones.

### deliveries

The milk khata: only days that differ from a household's usual `daily_qty`. Owner-only RLS; unique (`customer_id`, `day`).

| column      | type         | default           |
|-------------|--------------|-------------------|
| id          | uuid         | gen_random_uuid() |
| business_id | uuid         |                   |
| customer_id | uuid         |                   |
| day         | date         |                   |
| qty         | numeric(6,2) |                   |
| note        | text         |                   |
| created_at  | timestamptz  | now()             |

- **`qty` 0** means no delivery that day.

### payments

Every collection, so a bill can be paid in parts and each part reversed. Owner-only RLS.

| column       | type        | default           |
|--------------|-------------|-------------------|
| id           | uuid        | gen_random_uuid() |
| business_id  | uuid        |                   |
| bill_id      | uuid        |                   |
| customer_id  | uuid        |                   |
| amount       | integer     | (> 0)             |
| via          | text        |                   |
| collected_by | text        |                   |
| note         | text        |                   |
| reversed_at  | timestamptz |                   |
| created_at   | timestamptz | now()             |

- **`via`**: `cash`, `easypaisa`, `jazzcash` or `bank`. **`collected_by`**: a collector's name, or empty for the owner.
- The part of a payment above what the bill still needed goes to `customers.credit` (the row keeps the full amount, `note` says how much went to credit).

All three are created in [business_types_and_extras.sql](business_types_and_extras.sql).

## Functions

### `public_bill(t text)`

- `security definer`, callable by `anon`.
- Returns one JSON object for the bill whose `token = t`, or `null`:
  `{ bill: { month, amount, status, paid_at, paid_via, created_at, claimed_at, claim_via, claim_rejected_at, breakdown, period_end, paid_amount, discount, extras }, customer: { name, plan, paid_until, details }, business: { name, type, whatsapp, due_day, show_qr }, methods: [{ kind, title, number, is_default, qr_url }] }`, default method first.
- No ids, no customer phone numbers, and not the claim's note or screenshot. Of `customers.details` only `grade`, `subjects`, `batch`, `school`, `route`, `shift`, `trip` and `connection_id`: never addresses, pickup points, parents' names or router serials.
- Definition: [public_bill.sql](public_bill.sql).
- Used by the public parent page `/b/[token]`.

### `claim_payment(t text, via text, ref text, note text, proof text)`

- Callable by `anon`. Records the parent's "I've paid" on the unpaid bill whose `token = t`: sets `claimed_at` = now, `claim_via`, `claim_ref`, `claim_note`, `claim_proof`, and clears `claim_rejected_at`. Also inserts a `claimed` row into `activity`.
- Definition: [payment_claims.sql](payment_claims.sql), with the `proofs` bucket and its rules (10 MB; png, jpeg, webp, heic, heif). The app shrinks every picture to a JPEG of at most 1600px before uploading, here and in `qr`.

### `delete_my_user(dry_run boolean default false)`

- `security definer`, callable by signed-in users only. Deletes the **caller** (`auth.uid()`), never anyone else: their business's activity, payments, deliveries, bills, payment methods, customers, plans and business row, then their `auth.users` row, in one transaction.
- `dry_run = true` only checks that the function exists, so the app can stop before removing any files.
- The app removes the business's storage files (QR images, payment screenshots) before calling it.
- Definition: [delete_account.sql](delete_account.sql), with the owner delete rule for `proofs`.

## Storage

### Bucket `proofs`

- Private: payment screenshots from parents.
- Anyone can upload into `<token>/…` while that bill is unpaid; only the business owner can read the files (the owner app uses signed URLs).
- The owner can delete them. Each file is deleted 30 days after its claim was checked (see `claim_checked_at`).
- Storage policies must say `objects.name`, not a bare `name`: in a subquery that joins `businesses`, `name` means the business name. [proofs_fix.sql](proofs_fix.sql) corrects the owner read and delete rules for `proofs` and the QR delete rule.
- `claim_proof` values starting with `/` are public sample files (demo data), shown as they are.

### Bucket `qr`

- Public.
- Max file size 2 MB; types `image/png`, `image/jpeg`, `image/webp`.
- Authenticated users can insert and update files.
- Owners can delete files in their own `<business_id>/` folder (see `qr_policies.sql`). Changing or removing the QR deletes the old file, so old QRs don't pile up.
