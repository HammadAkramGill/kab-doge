-- public_bill(t): everything the public parent page /b/[token] needs, and nothing more.
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- Returns one JSON object, or null when no bill has that token:
-- {
--   "bill":     { "month", "amount", "status", "paid_at", "paid_via", "created_at",
--                 "claimed_at", "claim_via", "claim_rejected_at",
--                 "breakdown", "period_end", "paid_amount", "discount", "extras" },
--   "customer": { "name", "plan", "paid_until", "details" },   -- details: only the safe fields below
--   "business": { "name", "type", "whatsapp", "due_day", "show_qr", "is_demo" },
--   "methods":  [ { "kind", "title", "number", "is_default", "qr_url" }, … ]  -- default first
-- }
-- No ids, not the customer's phone number, and not the claim's transaction id, note or screenshot.
-- Of customers.details only class, subjects, batch, school, route, shift, trip and connection id are
-- returned: never addresses, pickup points, parents' names or router serial numbers.

drop function if exists public.public_bill(text);

create function public.public_bill(t text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'bill', jsonb_build_object(
      'month', b.month,
      'amount', b.amount,
      'status', b.status,
      'paid_at', b.paid_at,
      'paid_via', b.paid_via,
      'created_at', b.created_at,
      'claimed_at', b.claimed_at,
      'claim_via', b.claim_via,
      'claim_rejected_at', b.claim_rejected_at,
      'breakdown', b.breakdown,
      'period_end', b.period_end,
      'paid_amount', b.paid_amount,
      'discount', b.discount,
      'extras', b.extras
    ),
    'customer', jsonb_build_object(
      'name', c.name,
      'plan', (select p.name from plans p where p.id = c.plan_id),
      'paid_until', c.paid_until,
      'details', coalesce((
        select jsonb_object_agg(d.key, d.value)
        from jsonb_each(coalesce(c.details, '{}'::jsonb)) d
        where d.key in ('grade', 'subjects', 'batch', 'school', 'route', 'shift', 'trip', 'connection_id')
      ), '{}'::jsonb)
    ),
    'business', jsonb_build_object(
      'name', biz.name,
      'type', biz.type,
      'whatsapp', biz.whatsapp,
      'due_day', biz.due_day,
      'show_qr', coalesce(biz.show_qr, false),
      'is_demo', coalesce(biz.is_demo, false)
    ),
    'methods', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', m.kind,
          'title', m.title,
          'number', m.number,
          'is_default', m.is_default,
          'qr_url', m.qr_url
        )
        order by m.is_default desc, m.created_at
      )
      from payment_methods m
      where m.business_id = biz.id
    ), '[]'::jsonb)
  )
  from bills b
  join customers c on c.id = b.customer_id
  join businesses biz on biz.id = b.business_id
  where b.token = t
  limit 1;
$$;

revoke all on function public.public_bill(text) from public;
grant execute on function public.public_bill(text) to anon, authenticated;
