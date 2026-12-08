-- KAMI Atlas: allow the "rules" (your review decisions) and "glossary" collections.
-- Run once in Supabase → SQL Editor → New query → Run.
alter table public.docs drop constraint if exists docs_collection_check;
alter table public.docs add constraint docs_collection_check
  check (collection in ('events','sources','ordnance','rules','glossary'));
