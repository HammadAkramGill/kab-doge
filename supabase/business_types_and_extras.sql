-- MASTER SQL: business types + collection extras. Run once, in one query.
-- Safe to run again.

-- ===== PART 1: business types =====
-- Business-type features: plans/packages, type-specific customer details,
-- period billing (gym/ISP), and a daily milk khata.

-- Plans: gym memberships, ISP packages, tuition/van fee presets
create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,                 -- "Monthly", "Quarterly", "10 Mbps"
  price integer not null,             -- whole rupees for one period
  period_months integer not null default 1,   -- 1, 3, 6, 12
  meta jsonb default '{}'::jsonb,     -- e.g. {"speed_mbps": 10} or {"includes": ["Cardio","PT"]}
  active boolean default true,
  sort integer default 0,
  created_at timestamptz default now()
);

-- Customer details per business type (class, subjects, route, username, area...)
alter table customers
  add column if not exists plan_id uuid references plans(id) on delete set null,
  add column if not exists details jsonb default '{}'::jsonb,
  add column if not exists paid_until date,       -- gym / ISP: membership or connection valid until
  add column if not exists daily_qty numeric(6,2), -- milk: usual litres/kg per day
  add column if not exists rate integer;           -- milk: rupees per litre/kg (overrides business rate)

-- Business-wide settings per type (milk unit and rate, van vacation months, etc.)
alter table businesses
  add column if not exists settings jsonb default '{}'::jsonb;

-- Bills can cover more than one month and carry a breakdown
alter table bills
  add column if not exists period_end date,
  add column if not exists breakdown jsonb;       -- e.g. milk: {"litres": 62, "rate": 220, "days": 31}

-- Milk khata: only the days that differ from the usual quantity
create table if not exists deliveries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  day date not null,
  qty numeric(6,2) not null,          -- 0 = no delivery that day
  note text,
  created_at timestamptz default now(),
  unique (customer_id, day)
);

-- Row level security: owners only
alter table plans enable row level security;
alter table deliveries enable row level security;

drop policy if exists "owners manage plans" on plans;
create policy "owners manage plans" on plans for all to authenticated
  using (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()))
  with check (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()));

drop policy if exists "owners manage deliveries" on deliveries;
create policy "owners manage deliveries" on deliveries for all to authenticated
  using (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()))
  with check (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()));

grant select, insert, update, delete on plans, deliveries to authenticated;


-- ===== PART 2: collection extras =====
-- Extras inspired by real ISP billing: discounts, one-time charges,
-- partial payments with advance credit, collectors, suspension.

alter table customers
  add column if not exists discount integer default 0,      -- monthly discount in rupees
  add column if not exists credit integer default 0,        -- advance credit (paid extra)
  add column if not exists suspended boolean default false; -- set by hand

alter table bills
  add column if not exists paid_amount integer default 0,   -- sum of payments on this bill
  add column if not exists discount integer default 0,
  add column if not exists extras jsonb;                    -- one-time charges, e.g. [{"label":"Installation","amount":1500}]

-- Every payment, so a bill can be paid in parts and each part can be reversed
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  bill_id uuid references bills(id) on delete set null,
  customer_id uuid references customers(id) on delete set null,
  amount integer not null check (amount > 0),
  via text,                    -- Cash, Easypaisa, JazzCash, Bank
  collected_by text,           -- collector / recovery agent name
  note text,
  reversed_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists payments_business_created on payments (business_id, created_at desc);

alter table payments enable row level security;
drop policy if exists "owners manage payments" on payments;
create policy "owners manage payments" on payments for all to authenticated
  using (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()))
  with check (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()));
grant select, insert, update, delete on payments to authenticated;
