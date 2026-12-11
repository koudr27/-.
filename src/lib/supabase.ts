import { createClient } from '@supabase/supabase-js';

// Public browser credentials only (never place secret/service_role keys in frontend code)
const DEFAULT_SUPABASE_URL = 'https://peqphgrphxrbtdvqgfyp.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4wwOopw77nuVD88r4ombBA_iGsiPhTb';

function resolveValidSupabaseUrl(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SUPABASE_URL;
  const trimmed = raw.trim();
  if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return trimmed.replace(/\/+$/, '');
  }
  return DEFAULT_SUPABASE_URL;
}

function resolveValidPublishableKey(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  const trimmed = raw.trim();
  const looksLikePublishableKey = trimmed.startsWith('sb_publishable_') && trimmed.length > 20;
  const looksLikeAnonJwt = trimmed.startsWith('eyJ') && trimmed.split('.').length === 3;
  if (looksLikePublishableKey || looksLikeAnonJwt) {
    return trimmed;
  }
  return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
}

export const supabaseUrl = resolveValidSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);

export const supabasePublishableKey = resolveValidPublishableKey(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type ReferralStatus = 'new' | 'reviewing' | 'contacted' | 'completed';

export interface ReferralRecord {
  id: string;
  ref_code: string;
  lang: 'fr' | 'ar';
  doctor_name: string;
  phone: string;
  doctor_email: string | null;
  department_id: string;
  department_name: string;
  doctor_practice: string;
  clinical_summary: string;
  consent_accepted: boolean;
  status: ReferralStatus;
  staff_notes: string;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}
