# Supabase & Cloudflare Workers Setup — Clinique KARA Oran

## 1. Existing Database Tables (Already Provisioned)
The existing Supabase project (`https://peqphgrphxrbtdvqgfyp.supabase.co`) already contains:
- `public.staff_users`
- `public.referrals`
- `public.bookings`

**Do not re-run `001_create_referrals.sql` or drop existing tables/data.**

## 2. Optional Security Hardening (`002_harden_bookings_rls.sql`)
If `public.bookings` still grants `SELECT` privileges to `anon`, run `supabase/migrations/002_harden_bookings_rls.sql` once in **Supabase Dashboard → SQL Editor** to explicitly revoke `anon` privileges and enforce `staff_users` RLS policies (non-destructive; preserves all rows and columns).

## 3. Staff Authentication (`/admin`)
- Keep public signups disabled in **Authentication → Providers → Email**.
- Ensure each authorized staff member exists in **Authentication → Users** (confirmed email) and is registered in `public.staff_users`:
  ```sql
  insert into public.staff_users (user_id, email, full_name, role)
  select id, email, 'Admin Clinique KARA', 'admin'
  from auth.users
  where email = 'YOUR_STAFF_EMAIL@example.com'
  on conflict (user_id) do nothing;
  ```

## 4. Environment Secrets
- Public browser credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) are configured safely in `src/lib/supabase.ts` (never place secret keys in `VITE_*` variables).
- Server-side `SUPABASE_SECRET_KEY` must ONLY be stored in Cloudflare Worker Secrets (`npx.cmd wrangler secret put SUPABASE_SECRET_KEY`) or local `.dev.vars` (never committed or zipped).

See `DEPLOY_AR.md` for step-by-step Windows PowerShell deployment instructions.
