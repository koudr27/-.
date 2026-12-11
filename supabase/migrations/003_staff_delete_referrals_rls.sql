-- Clinique KARA Oran — Non-Destructive RLS Policy for Authorized Staff Referral Deletion
-- Note: /api/referrals/:id already validates the Supabase Auth JWT and checks public.staff_users
-- server-side via SUPABASE_SECRET_KEY. This optional migration also aligns Postgres RLS on public.referrals.

grant delete on table public.referrals to authenticated;

drop policy if exists "staff_delete_referrals" on public.referrals;
create policy "staff_delete_referrals"
  on public.referrals
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.staff_users s
      where s.user_id = auth.uid()
        and s.role in ('staff', 'admin')
    )
  );
