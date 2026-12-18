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

- **`reminder_text`** is the owner's WhatsApp reminder, with `{name}` `{amount}` `{month}` `{link}` `{business}`. Empty means the app's default message.
- **`show_qr`**: show the payment QR on the public bill page.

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
| token       | text        | substr(md5(random()::text \|\| clock_timestamp()::text), 1, 10) |
| created_at  | timestamptz | now()                                                         |

- **Unique `(customer_id, month)`:** one bill per customer per month.
- **`status`** is `'pending'` or `'paid'`.
- **Due vs Late is not stored.** It is worked out from the date:
  - due date = the **later** of day `businesses.due_day` of `bills.month`, and 7 days after `bills.created_at` (so a customer added late in the month isn't Late straight away)
  - `paid` → **Paid**
  - `pending`, today past the due date → **Late**
  - `pending`, otherwise → **Due**
- **`reversed_at`** is set by "Reverse payment", for a payment marked by mistake after the 5-second Undo has gone. The bill goes back to `pending` with `paid_at` and `paid_via` cleared, and `reversed_at` records when. Just now shows it as "Reversed". It stays set if the bill is paid again later.
- **`token`** is a random 10-character id used for the public parent page `/b/[token]`.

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

## Functions

### `public_bill(t text)`

- `security definer`, callable by `anon`.
- Returns one JSON object for the bill whose `token = t`, or `null`:
  `{ bill: { month, amount, status, paid_at, paid_via, created_at }, customer: { name }, business: { name, whatsapp, due_day, show_qr }, methods: [{ kind, title, number, is_default, qr_url }] }`, default method first.
- No ids and no customer phone numbers.
- Definition: [public_bill.sql](public_bill.sql).
- Used by the public parent page `/b/[token]`.

## Storage

### Bucket `qr`

- Public.
- Max file size 2 MB; types `image/png`, `image/jpeg`, `image/webp`.
- Authenticated users can insert and update files.
- Owners can delete files in their own `<business_id>/` folder (see `qr_policies.sql`). Changing or removing the QR deletes the old file, so old QRs don't pile up.
