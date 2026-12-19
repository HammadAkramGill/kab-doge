-- "Delete my account" (Settings > Account).
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- The app first removes the business's files from storage (QR images and
-- payment screenshots), then calls delete_my_user(). That function deletes
-- every row of the caller's business (payments, milk deliveries and plans
-- included) and then the caller's own sign-in, all
-- in one transaction: if anything fails, nothing is deleted.

-- Owners may delete the payment screenshots sent for their bills
-- (account deletion, and the daily screenshot clean-up).
drop policy if exists "owners delete proofs" on storage.objects;
create policy "owners delete proofs" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'proofs' and exists (
      select 1 from public.bills b join public.businesses bz on bz.id = b.business_id
      where b.token = (storage.foldername(objects.name))[1] and bz.owner_id = auth.uid()
    )
  );

-- Deletes the signed-in user and everything of theirs. Only ever the caller:
-- it takes no user id, it uses auth.uid().
-- delete_my_user(true) only checks that the function exists and the caller is
-- signed in, so the app can stop before removing any files if it isn't set up.
create or replace function public.delete_my_user(dry_run boolean default false)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if dry_run then
    return true;
  end if;

  delete from activity        where business_id in (select id from businesses where owner_id = uid);
  delete from payments        where business_id in (select id from businesses where owner_id = uid);
  delete from deliveries      where business_id in (select id from businesses where owner_id = uid);
  delete from bills           where business_id in (select id from businesses where owner_id = uid);
  delete from payment_methods where business_id in (select id from businesses where owner_id = uid);
  delete from customers       where business_id in (select id from businesses where owner_id = uid);
  delete from plans           where business_id in (select id from businesses where owner_id = uid);
  delete from businesses      where owner_id = uid;

  -- files the app couldn't remove must not block deleting the user
  begin
    update storage.objects set owner = null where owner = uid;
  exception when others then
    null;
  end;

  delete from auth.users where id = uid;
  return true;
end;
$$;

revoke all on function public.delete_my_user(boolean) from public, anon;
grant execute on function public.delete_my_user(boolean) to authenticated;
