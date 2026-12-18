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
| created_at  | timestamptz | now()             |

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
| token       | text        | substr(md5(random()::text \|\| clock_timestamp()::text), 1, 10) |
| created_at  | timestamptz | now()                                                         |

- **Unique `(customer_id, month)`:** one bill per customer per month.
- **`status`** is `'pending'` or `'paid'`.
- **Due vs Late is not stored.** It is worked out from the date:
  - due date = `bills.month` + `businesses.due_day`
  - `paid` → **Paid**
  - `pending`, today past the due date → **Late**
  - `pending`, otherwise → **Due**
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
  `{ bill: { month, amount, status, paid_at, paid_via }, customer: { name }, business: { name, whatsapp, due_day, show_qr }, methods: [{ kind, title, number, is_default, qr_url }] }`, default method first.
- No ids and no customer phone numbers.
- Definition: [public_bill.sql](public_bill.sql).
- Used by the public parent page `/b/[token]`.

## Storage

### Bucket `qr`

- Public.
- Max file size 2 MB; types `image/png`, `image/jpeg`, `image/webp`.
- Authenticated users can insert and update files.
