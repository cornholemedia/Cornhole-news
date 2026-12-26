-- Banner background color. The existing row stays the current site blue.
-- Paste into Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe to run more than once.
-- Run supabase/migrations/20261104_site_announcement.sql first.
-- Apply this file BEFORE deploying the app that reads background_color.
-- The current site does not select this column, so applying it while that
-- version is still live does not change the banner.

do $$
begin
  if to_regclass('public.site_announcement') is null then
    raise exception 'Run supabase/migrations/20261104_site_announcement.sql first.';
  end if;
end $$;

alter table public.site_announcement
  add column if not exists background_color text not null default '#3f679b';

alter table public.site_announcement drop constraint if exists site_announcement_color_check;
alter table public.site_announcement
  add constraint site_announcement_color_check check (
    background_color ~ '^#[0-9a-f]{6}$'
  );

comment on column public.site_announcement.background_color is
  'Banner background as a lowercase #rrggbb color. Defaults to the site blue #3f679b.';
