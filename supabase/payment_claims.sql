-- Claim columns on bills (status stays 'pending' until the owner confirms)
alter table bills
  add column if not exists claimed_at timestamptz,
  add column if not exists claim_via text,
  add column if not exists claim_ref text,
  add column if not exists claim_note text,
  add column if not exists claim_proof text,
  add column if not exists claim_rejected_at timestamptz;

-- Parents (not logged in) can claim a payment only through this function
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
    claim_ref = left(ref, 60),
    claim_note = left(note, 300),
    claim_proof = left(proof, 200),
    claim_rejected_at = null
  where id = b.id;
end $$;
grant execute on function public.claim_payment(text, text, text, text, text) to anon, authenticated;

-- Helper for the upload rule below
create or replace function public.is_open_bill(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bills where token = t and status = 'pending');
$$;
grant execute on function public.is_open_bill(text) to anon, authenticated;

-- Private bucket for payment screenshots (10 MB, images only; the app sends small JPEGs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Anyone may upload a screenshot, but only into the folder of an unpaid bill's token
drop policy if exists "upload proof for open bill" on storage.objects;
create policy "upload proof for open bill" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'proofs' and public.is_open_bill((storage.foldername(objects.name))[1]));

-- Only the business owner can view screenshots for their bills
drop policy if exists "owners read proofs" on storage.objects;
create policy "owners read proofs" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'proofs' and exists (
      select 1 from bills b join businesses bz on bz.id = b.business_id
      where b.token = (storage.foldername(objects.name))[1] and bz.owner_id = auth.uid()
    )
  );
