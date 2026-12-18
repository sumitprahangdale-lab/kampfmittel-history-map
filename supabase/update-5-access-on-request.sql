-- KAMI Atlas: access on request (from 24 Dec 2026).
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Visitors can only SEND a request. Only the owner can read, approve or delete requests.
-- A visitor's link is checked with check_access(), which returns nothing unless the link is approved and not expired.
create table if not exists public.access_requests (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 120),
  email       text not null check (char_length(email) <= 200 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  company     text not null check (char_length(company) between 2 and 160),
  role        text check (role is null or char_length(role) <= 120),
  reason      text check (reason is null or char_length(reason) <= 1000),
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  token       text unique check (token is null or char_length(token) >= 24),
  expires_at  timestamptz,
  decided_at  timestamptz
);
alter table public.access_requests enable row level security;
drop policy if exists "access request" on public.access_requests;
drop policy if exists "access owner insert" on public.access_requests;
drop policy if exists "access owner read" on public.access_requests;
drop policy if exists "access owner update" on public.access_requests;
drop policy if exists "access owner delete" on public.access_requests;
create policy "access request" on public.access_requests for insert
  with check (status = 'pending' and token is null and expires_at is null and decided_at is null);
create policy "access owner insert" on public.access_requests for insert with check (public.is_owner());
create policy "access owner read"   on public.access_requests for select using (public.is_owner());
create policy "access owner update" on public.access_requests for update using (public.is_owner()) with check (public.is_owner());
create policy "access owner delete" on public.access_requests for delete using (public.is_owner());

create or replace function public.check_access(p_token text)
returns table (name text, company text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.name, r.company, r.expires_at from public.access_requests r
  where r.token = p_token and r.status = 'approved' and r.expires_at > now()
  limit 1;
$$;
revoke all on function public.check_access(text) from public;
grant execute on function public.check_access(text) to anon, authenticated;
