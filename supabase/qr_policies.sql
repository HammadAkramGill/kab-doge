-- Lets an owner remove their payment QR (Settings > Where customers pay):
-- delete their own files in the "qr" bucket, and the hidden "qr" placeholder
-- row in payment_methods.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Without these, RLS makes the deletes quietly do nothing: the QR still
-- disappears from bills, but old files stay in storage.

-- files live at qr/<business_id>/<timestamp>.<ext>
drop policy if exists "Owners delete their QR files" on storage.objects;
create policy "Owners delete their QR files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'qr'
    and exists (
      select 1 from public.businesses b
      where b.id::text = (storage.foldername(objects.name))[1] and b.owner_id = auth.uid()
    )
  );

drop policy if exists "Owners delete their payment methods" on public.payment_methods;
create policy "Owners delete their payment methods"
  on public.payment_methods
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = payment_methods.business_id and b.owner_id = auth.uid()
    )
  );
