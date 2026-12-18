-- Removes duplicate activity rows: the same kind for the same bill logged again
-- within 10 seconds of the first (double clicks, two tabs). The first row stays.
-- Safe to run more than once. Run in the Supabase SQL editor.

-- See what would go first, if you like:
-- select later.id, later.kind, later.title, later.created_at
-- from activity later
-- where later.bill_id is not null
--   and exists (
--     select 1 from activity earlier
--     where earlier.business_id = later.business_id
--       and earlier.kind = later.kind
--       and earlier.bill_id = later.bill_id
--       and earlier.id <> later.id
--       and (earlier.created_at, earlier.id) < (later.created_at, later.id)
--       and later.created_at - earlier.created_at <= interval '10 seconds'
--   );

delete from activity later
where later.bill_id is not null
  and exists (
    select 1 from activity earlier
    where earlier.business_id = later.business_id
      and earlier.kind = later.kind
      and earlier.bill_id = later.bill_id
      and earlier.id <> later.id
      and (earlier.created_at, earlier.id) < (later.created_at, later.id)
      and later.created_at - earlier.created_at <= interval '10 seconds'
  );
