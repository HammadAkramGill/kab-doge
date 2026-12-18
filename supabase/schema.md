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
| created_at | timestamptz | now()             |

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

## Functions

### `public_bill(t text)`

- `security definer`, callable by `anon`.
- Returns the bill whose `token = t`, its business, and the business's payment methods.
- Used by the public parent page `/b/[token]`.

## Storage

### Bucket `qr`

- Public.
- Max file size 2 MB; types `image/png`, `image/jpeg`, `image/webp`.
- Authenticated users can insert and update files.
