-- Demos are removed 24 hours after they're made.
-- Run once in the Supabase SQL editor, after demo.sql. Safe to run again.
--
-- cleanup_demos() deletes every demo business older than 24 hours with everything
-- in it (activity, payments, deliveries, bills, payment methods, customers, plans,
-- the screenshot and QR files), and the anonymous sign-ins that owned them. It also
-- removes anonymous sign-ins older than 24 hours that never got a business (a demo
-- that stopped half way). Real accounts are never touched: only businesses with
-- is_demo, and only users with is_anonymous.
--
-- Leaving a demo in the app (Reset, Switch demo type, Create my own account)
-- already deletes it straight away; this catches demos whose tab was just closed.
--
-- Scheduled with pg_cron every hour (not once a day), so a demo really is gone
-- within about 24 hours, as the demo banner says.

create or replace function public.cleanup_demos()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  old_ids uuid[];
  owners uuid[];
  n integer;
begin
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(owner_id), '{}')
  into old_ids, owners
  from businesses
  where is_demo and coalesce(demo_created_at, created_at) < now() - interval '24 hours';
  n := coalesce(array_length(old_ids, 1), 0);

  if n > 0 then
    -- files first: screenshots sit in a folder per bill token, QR images in a folder per business
    begin
      delete from storage.objects o
      where (o.bucket_id = 'proofs' and (storage.foldername(o.name))[1] in (select token from bills where business_id = any(old_ids)))
         or (o.bucket_id = 'qr' and (storage.foldername(o.name))[1] in (select id::text from unnest(old_ids) as id));
    exception when others then
      -- storage refusing a direct delete must not stop the rest
      raise notice 'Could not delete demo files from storage: %', sqlerrm;
    end;

    delete from activity        where business_id = any(old_ids);
    delete from payments        where business_id = any(old_ids);
    delete from deliveries      where business_id = any(old_ids);
    delete from bills           where business_id = any(old_ids);
    delete from payment_methods where business_id = any(old_ids);
    delete from customers       where business_id = any(old_ids);
    delete from plans           where business_id = any(old_ids);
    delete from businesses      where id = any(old_ids);
  end if;

  -- the anonymous sign-ins behind them, and any older than a day that never got a business
  begin
    update storage.objects set owner = null
    where owner in (
      select u.id from auth.users u
      where u.is_anonymous and (u.id = any(owners) or u.created_at < now() - interval '24 hours')
        and not exists (select 1 from businesses b where b.owner_id = u.id)
    );
  exception when others then
    null;
  end;
  delete from auth.users u
  where u.is_anonymous
    and (u.id = any(owners) or u.created_at < now() - interval '24 hours')
    and not exists (select 1 from businesses b where b.owner_id = u.id);

  return n;
end;
$$;

-- only the scheduled job (and you, in the SQL editor) runs this
revoke all on function public.cleanup_demos() from public, anon, authenticated;

-- Every hour at :15, if pg_cron can be used here.
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('kab-doge-cleanup-demos', '15 * * * *', 'select public.cleanup_demos()');
  raise notice 'Scheduled: cleanup_demos() runs every hour with pg_cron.';
exception when others then
  raise notice 'pg_cron is not available here (%). Run select public.cleanup_demos(); now and then, or switch pg_cron on (Database → Extensions).', sqlerrm;
end;
$$;
