-- Fix: parents' claims don't show up live, in the bell or in Just now.
--
-- The live claim_payment() is the older one from payment_claims.sql, which doesn't write an
-- activity row (it probably ran after activity.sql and replaced its version). This puts back
-- the version that writes the "claimed" row, and makes sure activity is in realtime.
-- Safe to run more than once. Run in the Supabase SQL editor.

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
