-- Demo mode: businesses made from /demo for people trying the app (already run in Supabase).
-- Each visitor signs in anonymously and gets their own demo business; cleanup_demos()
-- (demo_cleanup.sql) removes demos older than 24 hours.
-- Also switch on Authentication → Sign In / Providers → "Allow anonymous sign-ins".

alter table public.businesses add column if not exists is_demo boolean not null default false;
alter table public.businesses add column if not exists demo_created_at timestamptz;
