-- Clinique KARA Oran — Non-Destructive RLS Hardening for Existing public.bookings
-- NOTE: public.bookings already exists in Supabase. Do NOT drop or recreate it.
-- Run this script ONLY if you want to explicitly revoke anon privileges on public.bookings
-- and ensure authenticated clinic staff (public.staff_users) have select/update policies.

alter table public.bookings enable row level security;

revoke all on table public.bookings from anon;
revoke all on table public.bookings from authenticated;
grant select, update on table public.bookings to authenticated;

drop policy if exists "staff_select_bookings" on public.bookings;
create policy "staff_select_bookings"
  on public.bookings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.staff_users s
      where s.user_id = auth.uid()
    )
  );

drop policy if exists "staff_update_bookings" on public.bookings;
create policy "staff_update_bookings"
  on public.bookings
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.staff_users s
      where s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.staff_users s
      where s.user_id = auth.uid()
    )
  );
