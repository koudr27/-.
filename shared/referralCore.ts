import { createClient } from '@supabase/supabase-js';

export interface WorkerEnv {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  REFERRAL_EMAIL?: string;
  BOOKING_RECIPIENT_EMAIL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

const DEFAULT_SUPABASE_URL = 'https://peqphgrphxrbtdvqgfyp.supabase.co';

const ALLOWED_DEPARTMENTS = new Set([
  'chirurgie',
  'cardiologie',
  'rythmologie',
  'pediatrique',
  'anesthesie',
  'imagerie',
  'urgences',
]);

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^[0-9+\s()-]{8,25}$/;

// In-memory sliding-window IP rate limiters (protects warm Worker isolates)
const referralRateStore = new Map<string, number[]>();
const bookingRateStore = new Map<string, number[]>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const REFERRAL_RATE_MAX_REQUESTS = 5;
const BOOKING_RATE_MAX_REQUESTS = 10;

function checkSlidingWindowLimit(
  store: Map<string, number[]>,
  ip: string,
  maxRequests: number
): boolean {
  const now = Date.now();
  const timestamps = (store.get(ip) || []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (timestamps.length >= maxRequests) {
    store.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  store.set(ip, timestamps);
  return false;
}

export function isRateLimited(ip: string): boolean {
  return checkSlidingWindowLimit(referralRateStore, ip, REFERRAL_RATE_MAX_REQUESTS);
}

export function isBookingRateLimited(ip: string): boolean {
  return checkSlidingWindowLimit(bookingRateStore, ip, BOOKING_RATE_MAX_REQUESTS);
}

export function sanitizeLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function generateReferenceSuffix(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(10000 + (arr[0] % 90000));
}

export function getSupabaseAdminClient(env: WorkerEnv) {
  const url = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
  const secretKey = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!url || !secretKey) {
    return null;
  }

  return createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function hasMailTransportConfigured(env: WorkerEnv): boolean {
  return Boolean((env.RESEND_API_KEY || '').trim());
}

export async function dispatchEmail(
  env: WorkerEnv,
  {
    recipient,
    replyTo,
    subject,
    textBody,
  }: {
    recipient: string;
    replyTo?: string;
    subject: string;
    textBody: string;
  }
): Promise<{ delivered: boolean; provider?: string }> {
  const safeReplyTo =
    replyTo && EMAIL_REGEX.test(replyTo) && !/[\r\n]/.test(replyTo) ? replyTo : undefined;

  const resendKey = (env.RESEND_API_KEY || '').trim();
  if (!resendKey) {
    return { delivered: false };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: (env.RESEND_FROM_EMAIL || '').trim() || 'Clinique KARA <onboarding@resend.dev>',
      to: [recipient],
      reply_to: safeReplyTo,
      subject,
      text: textBody,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend API error (${res.status}): ${errText}`);
  }

  return { delivered: true, provider: 'resend' };
}

export interface ReferralSubmissionResult {
  status: number;
  body: {
    ok: boolean;
    code?: string;
    message?: string;
    refCode?: string;
    storedInDb?: boolean;
    emailDelivered?: boolean;
  };
}

export async function processReferralSubmission(
  rawBody: unknown,
  clientIpRaw: string,
  env: WorkerEnv
): Promise<ReferralSubmissionResult> {
  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const lang = body.lang === 'ar' ? 'ar' : 'fr';

  try {
    const clientIp = sanitizeLine(clientIpRaw || 'unknown', 64) || 'unknown';
    if (isRateLimited(clientIp)) {
      return {
        status: 429,
        body: {
          ok: false,
          code: 'RATE_LIMITED',
          message:
            lang === 'ar'
              ? 'تم إرسال عدة طلبات متتالية. يرجى الانتظار بضع دقائق قبل إعادة المحاولة.'
              : 'Trop de demandes envoyées récemment. Veuillez patienter quelques minutes avant de réessayer.',
        },
      };
    }

    // Honeypot check
    const trapValue = sanitizeLine(body.website, 120);
    if (trapValue.length > 0) {
      return {
        status: 400,
        body: {
          ok: false,
          code: 'SPAM_DETECTED',
          message:
            lang === 'ar'
              ? 'تعذر التحقق من صحة الطلب.'
              : 'La validation de la demande a échoué.',
        },
      };
    }

    // Minimum human interaction time check (>= 1.5s)
    const startedAt = Number(body.formStartedAt);
    if (!Number.isFinite(startedAt) || Date.now() - startedAt < 1500) {
      return {
        status: 400,
        body: {
          ok: false,
          code: 'TOO_FAST',
          message:
            lang === 'ar'
              ? 'يرجى التحقق من الحقول ثم إعادة إرسال النموذج.'
              : 'Veuillez vérifier les informations saisies avant d’envoyer.',
        },
      };
    }

    const fullName = sanitizeLine(body.fullName, 120);
    const phone = sanitizeLine(body.phone, 30);
    const email = sanitizeLine(body.email, 160);
    const departmentId = sanitizeLine(body.departmentId, 60);
    const departmentName = sanitizeLine(body.departmentName, 160);
    const doctorPractice = sanitizeLine(body.doctorPractice, 160);
    const notes = sanitizeText(body.notes, 2000);
    const consentAccepted = body.consentAccepted === true;

    if (fullName.length < 3) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى إدخال اسم الطبيب الموجه كاملاً.'
              : 'Veuillez indiquer le nom complet du médecin traitant.',
        },
      };
    }

    if (!PHONE_REGEX.test(phone)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى إدخال رقم هاتف صحيح.'
              : 'Veuillez saisir un numéro de téléphone valide.',
        },
      };
    }

    if (email && !EMAIL_REGEX.test(email)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'صيغة البريد الإلكتروني غير صحيحة.'
              : 'Le format de l’adresse e-mail est invalide.',
        },
      };
    }

    if (!ALLOWED_DEPARTMENTS.has(departmentId)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى اختيار قسم طبي صحيح.'
              : 'Veuillez sélectionner un département médical valide.',
        },
      };
    }

    if (doctorPractice.length < 2) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى تحديد المؤسسة الصحية أو الولاية.'
              : 'Veuillez indiquer votre structure d’exercice ou wilaya.',
        },
      };
    }

    if (notes.length < 10) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى كتابة ملخص سريري مختصر (10 أحرف على الأقل).'
              : 'Veuillez fournir un bref résumé clinique (10 caractères minimum).',
        },
      };
    }

    if (!consentAccepted) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى تأكيد الموافقة والالتزام بضوابط سرية البيانات الطبية قبل الإرسال.'
              : 'Veuillez confirmer le consentement et le respect de la confidentialité médicale.',
        },
      };
    }

    const supabaseAdmin = getSupabaseAdminClient(env);
    if (!supabaseAdmin) {
      console.warn(
        'Referral storage unavailable: missing server-side SUPABASE_SECRET_KEY.'
      );
      return {
        status: 503,
        body: {
          ok: false,
          code: 'DATABASE_NOT_CONFIGURED',
          message:
            lang === 'ar'
              ? 'قاعدة بيانات الإحالات غير مهيأة حالياً على الخادم (مفتاح Supabase السري غير مضبوط). يرجى الاتصال بالأمانة الطبية على 0660929670 / 0660929607.'
              : 'La base de données des orientations médicales n’est pas encore configurée sur le serveur. Veuillez contacter le secrétariat au 0660929670 / 0660929607.',
        },
      };
    }

    const refCode = `KARA-REF-${new Date().getFullYear()}-${generateReferenceSuffix()}`;

    const { error: insertError } = await supabaseAdmin.from('referrals').insert({
      ref_code: refCode,
      lang,
      doctor_name: fullName,
      phone,
      doctor_email: email || null,
      department_id: departmentId,
      department_name: departmentName || departmentId,
      doctor_practice: doctorPractice,
      clinical_summary: notes,
      consent_accepted: true,
      status: 'new',
    });

    if (insertError) {
      console.error('Supabase referral insert failed:', insertError.message, insertError.code);
      return {
        status: 503,
        body: {
          ok: false,
          code: 'DATABASE_ERROR',
          message:
            lang === 'ar'
              ? 'تعذر حفظ إحالة المريض في قاعدة البيانات حالياً. يرجى الاتصال بالأمانة الطبية على 0660929670 / 0660929607.'
              : 'Impossible d’enregistrer l’orientation médicale dans la base de données pour le moment. Veuillez appeler le 0660929670 / 0660929607.',
        },
      };
    }

    let emailDelivered = false;
    try {
      const recipient = (env.REFERRAL_EMAIL || '').trim();
      if (recipient && EMAIL_REGEX.test(recipient) && hasMailTransportConfigured(env)) {
        const subject = `[Clinique KARA] Orientation médicale (${departmentName || departmentId}) — ${refCode}`;
        const textBody = [
          `Nouvelle orientation médicale — Clinique KARA Oran`,
          `Référence : ${refCode}`,
          `Médecin traitant : ${fullName}`,
          `Téléphone : ${phone}`,
          email ? `E-mail du médecin : ${email}` : null,
          `Structure / Wilaya : ${doctorPractice}`,
          `Département sollicité : ${departmentName || departmentId}`,
          `--------------------------------------------------`,
          `Résumé clinique :`,
          notes,
        ]
          .filter(Boolean)
          .join('\n');

        const emailRes = await dispatchEmail(env, {
          recipient,
          replyTo: email,
          subject,
          textBody,
        });
        emailDelivered = emailRes.delivered;
      }
    } catch (mailErr) {
      console.error('Optional referral email failed:', mailErr);
    }

    return {
      status: 201,
      body: {
        ok: true,
        refCode,
        storedInDb: true,
        emailDelivered,
      },
    };
  } catch (err) {
    console.error('Referral processing error:', err);
    return {
      status: 500,
      body: {
        ok: false,
        code: 'INTERNAL_ERROR',
        message:
          lang === 'ar'
            ? 'حدث خطأ غير متوقع أثناء إرسال الإحالة. يرجى الاتصال بالأمانة الطبية على 0660929670 / 0660929607.'
            : 'Une erreur interne est survenue lors de l’envoi. Veuillez contacter le secrétariat au 0660929670 / 0660929607.',
      },
    };
  }
}

export interface BookingSubmissionResult {
  status: number;
  body: {
    ok: boolean;
    code?: string;
    message?: string;
    refCode?: string;
    storedInDb?: boolean;
    emailDelivered?: boolean;
  };
}

export async function processBookingSubmission(
  rawBody: unknown,
  clientIpRaw: string,
  env: WorkerEnv
): Promise<BookingSubmissionResult> {
  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const lang = body.lang === 'ar' ? 'ar' : 'fr';

  try {
    const clientIp = sanitizeLine(clientIpRaw || 'unknown', 64) || 'unknown';
    if (isBookingRateLimited(clientIp)) {
      return {
        status: 429,
        body: {
          ok: false,
          code: 'RATE_LIMITED',
          message:
            lang === 'ar'
              ? 'تم إرسال عدة طلبات متتالية. يرجى الانتظار بضع دقائق قبل إعادة المحاولة.'
              : 'Trop de demandes envoyées récemment. Veuillez patienter quelques minutes avant de réessayer.',
        },
      };
    }

    const mode = body.mode === 'doctor' ? 'doctor' : 'patient';
    const fullName = sanitizeLine(body.fullName, 120);
    const phone = sanitizeLine(body.phone, 40);
    const email = sanitizeLine(body.email, 160);
    const departmentId = sanitizeLine(body.departmentId, 60);
    const departmentName = sanitizeLine(body.departmentName, 160);
    const doctorPractice = sanitizeLine(body.doctorPractice, 160);
    const notes = sanitizeText(body.notes, 2000);

    if (fullName.length < 3) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى إدخال الاسم الكامل.'
              : 'Veuillez indiquer votre nom complet.',
        },
      };
    }

    if (!PHONE_REGEX.test(phone)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى إدخال رقم هاتف صحيح.'
              : 'Veuillez saisir un numéro de téléphone valide.',
        },
      };
    }

    if (email && !EMAIL_REGEX.test(email)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'صيغة البريد الإلكتروني غير صحيحة.'
              : 'Le format de l’adresse e-mail est invalide.',
        },
      };
    }

    if (departmentId && !ALLOWED_DEPARTMENTS.has(departmentId)) {
      return {
        status: 400,
        body: {
          ok: false,
          message:
            lang === 'ar'
              ? 'يرجى اختيار قسم طبي صحيح.'
              : 'Veuillez sélectionner un département médical valide.',
        },
      };
    }

    const supabaseAdmin = getSupabaseAdminClient(env);
    if (!supabaseAdmin) {
      console.warn(
        'Booking storage unavailable: missing server-side SUPABASE_SECRET_KEY.'
      );
      return {
        status: 503,
        body: {
          ok: false,
          code: 'DATABASE_NOT_CONFIGURED',
          message:
            lang === 'ar'
              ? 'قاعدة بيانات المواعيد غير مهيأة حالياً على الخادم. يرجى الاتصال بالأمانة الطبية على 0660929670 / 0660929607.'
              : 'La base de données des rendez-vous n’est pas encore configurée sur le serveur. Veuillez contacter le secrétariat au 0660929670 / 0660929607.',
        },
      };
    }

    const refCode = `KARA-${new Date().getFullYear()}-${generateReferenceSuffix()}`;

    const { error: insertError } = await supabaseAdmin.from('bookings').insert({
      ref_code: refCode,
      mode,
      lang,
      full_name: fullName,
      phone,
      email: email || null,
      department_id: departmentId,
      department_name: departmentName || departmentId,
      doctor_practice: doctorPractice,
      notes,
      status: 'new',
    });

    if (insertError) {
      console.error('Supabase booking insert failed:', insertError.message, insertError.code);
      return {
        status: 503,
        body: {
          ok: false,
          code: 'DATABASE_ERROR',
          message:
            lang === 'ar'
              ? 'تعذر حفظ طلب الموعد في قاعدة البيانات حالياً. يرجى الاتصال بالأمانة الطبية على 0660929670 / 0660929607.'
              : 'Impossible d’enregistrer la demande de rendez-vous pour le moment. Veuillez appeler le 0660929670 / 0660929607.',
        },
      };
    }

    let emailDelivered = false;
    try {
      const recipient = (
        env.BOOKING_RECIPIENT_EMAIL ||
        env.REFERRAL_EMAIL ||
        ''
      ).trim();

      if (recipient && EMAIL_REGEX.test(recipient) && hasMailTransportConfigured(env)) {
        const isDoctor = mode === 'doctor';
        const subject = `[Clinique KARA] ${
          isDoctor ? 'Orientation médecin' : 'Nouvelle demande de RDV'
        } — ${refCode}`;

        const textBody = [
          `Référence : ${refCode}`,
          `Type : ${isDoctor ? 'Orientation médecin' : 'Patient / Famille'}`,
          `Nom : ${fullName}`,
          `Téléphone : ${phone}`,
          email ? `E-mail : ${email}` : null,
          departmentName || departmentId
            ? `Département : ${departmentName || departmentId}`
            : null,
          doctorPractice ? `Structure / Wilaya : ${doctorPractice}` : null,
          notes ? `\nDétails :\n${notes}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        const result = await dispatchEmail(env, {
          recipient,
          replyTo: email,
          subject,
          textBody,
        });
        emailDelivered = result.delivered;
      }
    } catch (mailErr) {
      console.error('Booking email delivery failed:', mailErr);
    }

    return {
      status: 201,
      body: {
        ok: true,
        refCode,
        storedInDb: true,
        emailDelivered,
      },
    };
  } catch (err) {
    console.error('Booking API error:', err);
    return {
      status: 500,
      body: {
        ok: false,
        code: 'INTERNAL_ERROR',
        message:
          lang === 'ar'
            ? 'حدث خطأ داخلي أثناء حفظ الموعد.'
            : 'Erreur interne lors de l’enregistrement.',
      },
    };
  }
}
