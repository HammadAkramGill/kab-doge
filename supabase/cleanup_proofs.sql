-- Payment screenshots are deleted 30 days after the business checks them.
-- Run once in the Supabase SQL editor, after payment_claims.sql. Safe to run again.
--
-- 1. bills.claim_checked_at: when the owner confirmed or rejected the claim
--    (or settled it another way: Mark paid, Reverse payment). Set by a trigger,
--    so the app doesn't have to, and cleared again if the claim reopens (Undo,
--    or the parent claims again).
-- 2. cleanup_old_proofs(): deletes screenshots checked more than 30 days ago,
--    and screenshots no bill uses any more, and clears bills.claim_proof.
-- 3. A daily pg_cron job, if pg_cron is available. If it isn't, the owner app
--    calls cleanup_old_proofs() once a day instead.

alter table public.bills add column if not exists claim_checked_at timestamptz;

create or replace function public.stamp_claim_checked()
returns trigger
language plpgsql
as $$
declare
  was_open boolean := old.status = 'pending' and old.claimed_at is not null and old.claim_rejected_at is null;
  is_open  boolean := new.status = 'pending' and new.claimed_at is not null and new.claim_rejected_at is null;
begin
  if is_open then
    new.claim_checked_at := null;
  elsif was_open and new.claim_proof is not null and new.claim_checked_at is null then
    new.claim_checked_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists stamp_claim_checked on public.bills;
create trigger stamp_claim_checked
  before update on public.bills
  for each row execute function public.stamp_claim_checked();

-- claims checked before this file was run: count them as checked when they were settled
update public.bills
set claim_checked_at = coalesce(claim_rejected_at, paid_at, reversed_at, now())
where claim_proof is not null
  and claim_checked_at is null
  and not (status = 'pending' and claimed_at is not null and claim_rejected_at is null);

-- Owners may delete the payment screenshots sent for their bills (also in delete_account.sql).
drop policy if exists "owners delete proofs" on storage.objects;
create policy "owners delete proofs" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'proofs' and exists (
      select 1 from public.bills b join public.businesses bz on bz.id = b.business_id
      where b.token = (storage.foldername(objects.name))[1] and bz.owner_id = auth.uid()
    )
  );

-- Returns how many bills had their screenshot removed, or -1 if storage
-- refused a direct delete (the app then removes the files itself).
create or replace function public.cleanup_old_proofs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  begin
    delete from storage.objects o
    where o.bucket_id = 'proofs'
      and o.created_at < now() - interval '30 days'
      and not exists (
        select 1 from public.bills b
        where b.claim_proof = o.name
          and (b.claim_checked_at is null or b.claim_checked_at > now() - interval '30 days')
      );
  exception when others then
    raise notice 'Could not delete screenshots from storage directly: %', sqlerrm;
    return -1;
  end;

  update public.bills
  set claim_proof = null
  where claim_proof is not null
    and claim_checked_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- harmless to run any time: it only removes what is already due
revoke all on function public.cleanup_old_proofs() from public, anon;
grant execute on function public.cleanup_old_proofs() to authenticated;

-- Every day at 02:30 Pakistan time (21:30 UTC), if pg_cron can be used here.
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('kab-doge-cleanup-proofs', '30 21 * * *', 'select public.cleanup_old_proofs()');
  raise notice 'Scheduled: cleanup_old_proofs() runs daily with pg_cron.';
exception when others then
  raise notice 'pg_cron is not available here (%). The owner app will run the clean-up once a day instead.', sqlerrm;
end;
$$;
