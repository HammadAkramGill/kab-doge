-- Fixes payment screenshots (and QR clean-up) for owners.
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- The bug: inside these policies, a bare `name` in the subquery resolved to
-- businesses.name (the business's name), not storage.objects.name (the file
-- path). So the folder compared with the bill token (or business id) was
-- taken from the business name, never matched, and owners couldn't open,
-- delete or replace the files. Storage then answers "Object not found".
-- The fix: say objects.name.

-- Owners can view the screenshots sent for their bills: proofs/<token>/<file>
drop policy if exists "owners read proofs" on storage.objects;
create policy "owners read proofs" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'proofs' and exists (
      select 1 from public.bills b join public.businesses bz on bz.id = b.business_id
      where b.token = (storage.foldername(objects.name))[1] and bz.owner_id = auth.uid()
    )
  );

-- Owners can delete those screenshots (account deletion, the daily clean-up)
drop policy if exists "owners delete proofs" on storage.objects;
create policy "owners delete proofs" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'proofs' and exists (
      select 1 from public.bills b join public.businesses bz on bz.id = b.business_id
      where b.token = (storage.foldername(objects.name))[1] and bz.owner_id = auth.uid()
    )
  );

-- Owners can delete their own payment QR files: qr/<business_id>/<file>
drop policy if exists "Owners delete their QR files" on storage.objects;
create policy "Owners delete their QR files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'qr' and exists (
      select 1 from public.businesses b
      where b.id::text = (storage.foldername(objects.name))[1] and b.owner_id = auth.uid()
    )
  );
