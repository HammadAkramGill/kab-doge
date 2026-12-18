-- Activity feed for notifications (every event in the business)
create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  bill_id uuid references bills(id) on delete set null,
  customer_id uuid references customers(id) on delete set null,
  kind text not null,          -- paid, claimed, verified, rejected, reminded, reversed,
                               -- customer_added, customer_edited, customer_stopped, customer_deleted
  title text,                  -- customer name at the time (kept even if the customer is deleted)
  amount integer,
  meta jsonb default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists activity_business_created on activity (business_id, created_at desc);

alter table activity enable row level security;

drop policy if exists "owners manage activity" on activity;
create policy "owners manage activity" on activity
  for all to authenticated
  using (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()))
  with check (exists (select 1 from businesses bz where bz.id = business_id and bz.owner_id = auth.uid()));

grant select, insert, update, delete on activity to authenticated;

-- Live updates in the app (new claims pop up instantly)
do $$ begin
  alter publication supabase_realtime add table activity;
exception when duplicate_object then null;
end $$;

-- Claim now also writes a notification (same parameters as before; ref is no longer used)
create or replace function public.claim_payment(t text, via text, ref text, note text, proof text)
returns void language plpgsql security definer set search_path = public as $$
declare b bills;
begin
  select * into b from bills where token = t;
  if not found then raise exception 'Bill not found'; end if;
  if b.status = 'paid' then raise exception 'This bill is already paid'; end if;
  if b.claimed_at is not null and b.claimed_at > now() - interval '2 minutes' then
    raise exception 'Please wait a moment before trying again';
  end if;
  update bills set
    claimed_at = now(),
    claim_via = left(via, 30),
    claim_ref = null,
    claim_note = left(note, 300),
    claim_proof = left(proof, 200),
    claim_rejected_at = null
  where id = b.id;

  insert into activity (business_id, bill_id, customer_id, kind, title, amount, meta)
  select b.business_id, b.id, b.customer_id, 'claimed', c.name, b.amount,
         jsonb_build_object('via', left(via, 30), 'has_proof', proof is not null)
  from customers c where c.id = b.customer_id;
end $$;
grant execute on function public.claim_payment(text, text, text, text, text) to anon, authenticated;
