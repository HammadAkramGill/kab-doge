-- Lets an owner delete their own customers and bills (Delete customer, and
-- "Start billing: Next month" removing this month's unpaid bill).
-- Run once in the Supabase SQL editor. Safe to run again.
-- Without these, RLS makes deletes quietly do nothing.

drop policy if exists "Owners delete their bills" on public.bills;
create policy "Owners delete their bills"
  on public.bills
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = bills.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "Owners delete their customers" on public.customers;
create policy "Owners delete their customers"
  on public.customers
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = customers.business_id and b.owner_id = auth.uid()
    )
  );
