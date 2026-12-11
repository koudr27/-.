import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  PhoneCall,
  MapPin,
  Mail,
  Clock,
  CheckCircle2,
  AlertCircle,
  Bus,
  ExternalLink,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import { CLINIC_INFO, DEPARTMENTS, Lang, UI_COPY } from '../data/clinicData';

interface BookingAndContactProps {
  lang: Lang;
  bookingMode: 'patient' | 'doctor';
  onChangeMode: (mode: 'patient' | 'doctor') => void;
  selectedDepartmentId: string;
  onOpenBookingPage: () => void;
}

interface FormState {
  fullName: string;
  phone: string;
  email: string;
  departmentId: string;
  doctorPractice: string;
  notes: string;
  consentAccepted: boolean;
  website: string; // Anti-spam honeypot field
}

interface ReferralResponse {
  ok: boolean;
  refCode: string;
  storedInDb: boolean;
  emailDelivered: boolean;
}

export function BookingAndContact({
  lang,
  bookingMode,
  onChangeMode,
  selectedDepartmentId,
  onOpenBookingPage,
}: BookingAndContactProps) {
  const formStartedAtRef = useRef<number>(Date.now());
  const [form, setForm] = useState<FormState>({
    fullName: '',
    phone: '',
    email: '',
    departmentId: selectedDepartmentId || DEPARTMENTS[0].id,
    doctorPractice: '',
    notes: '',
    consentAccepted: false,
    website: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<ReferralResponse | null>(null);

  useEffect(() => {
    if (selectedDepartmentId) {
      setForm((prev) => ({ ...prev, departmentId: selectedDepartmentId }));
    }
  }, [selectedDepartmentId]);

  useEffect(() => {
    if (bookingMode === 'doctor') {
      formStartedAtRef.current = Date.now();
    }
  }, [bookingMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = form.fullName.trim();
    const trimmedPhone = form.phone.trim();
    const trimmedEmail = form.email.trim();
    const trimmedPractice = form.doctorPractice.trim();
    const trimmedNotes = form.notes.trim();

    if (trimmedName.length < 3) {
      setError(
        lang === 'fr'
          ? 'Veuillez indiquer le nom complet du médecin traitant.'
          : 'يرجى إدخال اسم الطبيب الموجه كاملاً.'
      );
      return;
    }

    if (!/^[0-9+\s()-]{8,25}$/.test(trimmedPhone)) {
      setError(
        lang === 'fr'
          ? 'Veuillez saisir un numéro de téléphone valide.'
          : 'يرجى إدخال رقم هاتف صحيح.'
      );
      return;
    }

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(
        lang === 'fr'
          ? 'Le format de l’adresse e-mail semble invalide.'
          : 'صيغة البريد الإلكتروني غير صحيحة.'
      );
      return;
    }

    if (trimmedPractice.length < 2) {
      setError(
        lang === 'fr'
          ? 'Veuillez indiquer votre structure d’exercice ou wilaya.'
          : 'يرجى تحديد المؤسسة الصحية أو الولاية.'
      );
      return;
    }

    if (trimmedNotes.length < 10) {
      setError(
        lang === 'fr'
          ? 'Veuillez saisir un bref résumé clinique (10 caractères minimum).'
          : 'يرجى كتابة ملخص سريري مختصر (10 أحرف على الأقل).'
      );
      return;
    }

    if (!form.consentAccepted) {
      setError(
        lang === 'fr'
          ? 'Veuillez confirmer la case de confidentialité médicale avant l’envoi.'
          : 'يرجى تأكيد الالتزام بضوابط سرية البيانات الطبية قبل الإرسال.'
      );
      return;
    }

    const deptObj = DEPARTMENTS.find((d) => d.id === form.departmentId) || DEPARTMENTS[0];
    setSubmitting(true);

    try {
      const response = await fetch('/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          fullName: trimmedName,
          phone: trimmedPhone,
          email: trimmedEmail,
          departmentId: form.departmentId,
          departmentName: deptObj.name[lang],
          doctorPractice: trimmedPractice,
          notes: trimmedNotes,
          consentAccepted: form.consentAccepted,
          website: form.website,
          formStartedAt: formStartedAtRef.current,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : null;

      if (!response.ok || !data?.ok || data?.storedInDb !== true) {
        setSubmittedResult(null);
        setError(
          data?.message ||
            (lang === 'fr'
              ? `L’enregistrement de l’orientation n’a pas pu être confirmé (HTTP ${response.status}). Veuillez appeler le secrétariat médical.`
              : `تعذر تأكيد تسجيل إحالة المريض (HTTP ${response.status}). يرجى الاتصال مباشرة بالأمانة الطبية.`)
        );
        return;
      }

      setSubmittedResult({
        ok: true,
        refCode: data.refCode,
        storedInDb: true,
        emailDelivered: Boolean(data.emailDelivered),
      });
    } catch {
      setSubmittedResult(null);
      setError(
        lang === 'fr'
          ? 'Erreur de connexion au serveur. Veuillez contacter le secrétariat par téléphone.'
          : 'تعذر الاتصال بالخادم. يرجى التواصل هاتفياً مع الأمانة الطبية.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetSubmission = () => {
    setSubmittedResult(null);
    setError(null);
    formStartedAtRef.current = Date.now();
    setForm({
      fullName: '',
      phone: '',
      email: '',
      departmentId: selectedDepartmentId || DEPARTMENTS[0].id,
      doctorPractice: '',
      notes: '',
      consentAccepted: false,
      website: '',
    });
  };

  return (
    <section id="contact" className="py-16 lg:py-20 bg-[#F9FAFB]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold text-[#1E2B7B] tracking-wide">
            {UI_COPY.bookingSection.kicker[lang]}
          </p>
          <h2
            className="font-editorial font-semibold text-slate-900 leading-tight"
            style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)', textWrap: 'balance' }}
          >
            {UI_COPY.bookingSection.title[lang]}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Booking / Referral Column */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            {/* Patient Calendar / Referring Physician Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div
                role="tablist"
                aria-label={lang === 'fr' ? 'Type de demande' : 'نوع الطلب'}
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingMode === 'patient'}
                  onClick={() => {
                    onChangeMode('patient');
                    setSubmittedResult(null);
                    setError(null);
                  }}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    bookingMode === 'patient'
                      ? 'bg-white text-[#1E2B7B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'fr'
                    ? 'Prendre rendez-vous (Agenda)'
                    : 'حجز موعد مباشر (التقويم)'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingMode === 'doctor'}
                  onClick={() => {
                    onChangeMode('doctor');
                    setSubmittedResult(null);
                    setError(null);
                    formStartedAtRef.current = Date.now();
                  }}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    bookingMode === 'doctor'
                      ? 'bg-white text-[#1E2B7B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'fr'
                    ? 'Je suis médecin (Adresser un malade)'
                    : 'أنا طبيب (إحالة مريض)'}
                </button>
              </div>
            </div>

            {bookingMode === 'patient' ? (
              <div className="bg-[#0F172A] text-white rounded-xl p-7 sm:p-10 border border-slate-800 space-y-7">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-200 tracking-wide">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'fr'
                        ? 'Consultation & Prise de rendez-vous · Clinique KARA'
                        : 'الاستشارات وحجز المواعيد · عيادة كارا'}
                    </span>
                  </div>

                  <h3
                    className="font-editorial font-semibold text-white leading-tight"
                    style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.25rem)', textWrap: 'balance' }}
                  >
                    {lang === 'fr'
                      ? 'Prenez rendez-vous en toute simplicité.'
                      : 'احجز موعدك بكل سهولة.'}
                  </h3>

                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-[52ch]">
                    {lang === 'fr'
                      ? 'Consultez les disponibilités et choisissez le créneau qui vous convient.'
                      : 'اطّلع على المواعيد المتاحة واختر الوقت المناسب لك.'}
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={onOpenBookingPage}
                      className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-[#0F172A] bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <Calendar className="w-4 h-4 shrink-0" />
                      <span>
                        {lang === 'fr' ? 'Prendre rendez-vous' : 'احجز موعدك الآن'}
                      </span>
                    </button>

                    <a
                      href={CLINIC_INFO.calendlyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{lang === 'fr' ? 'Nouvelle fenêtre' : 'نافذة جديدة'}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>

                  <div className="text-xs text-slate-400 leading-relaxed">
                    <span>{CLINIC_INFO.secretariatHours[lang]}</span>
                    <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                    <span>CNAS & CASNOS</span>
                  </div>
                </div>
              </div>
            ) : submittedResult?.storedInDb ? (
              <div className="py-6 space-y-5">
                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold text-slate-900">
                      {lang === 'fr'
                        ? 'Demande d’orientation envoyée avec succès'
                        : 'تم إرسال طلب الإحالة بنجاح'}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lang === 'fr'
                        ? `Votre demande d’orientation (${submittedResult.refCode}) a bien été transmise à la Clinique KARA. Notre équipe médicale vous contactera dans les plus brefs délais. En cas d’urgence vitale, veuillez appeler immédiatement notre ligne d’urgence.`
                        : `تم إرسال طلب إحالة المريض بنجاح تحت المرجع (${submittedResult.refCode})، وسيتم التواصل معكم من طرف الفريق الطبي في أقرب وقت ممكن. للحالات الاستعجالية الحرجة يرجى الاتصال فوراً بخط الطوارئ.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {CLINIC_INFO.adminPhones.map((num) => (
                    <a
                      key={num}
                      href={`tel:${num}`}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E2B7B] hover:bg-[#162060] rounded-lg whitespace-nowrap tabular-nums"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <bdi dir="ltr">{num}</bdi>
                    </a>
                  ))}
                  <button
                    type="button"
                    onClick={resetSubmission}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'fr' ? 'Nouvelle orientation' : 'إرسال إحالة جديدة'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* Honeypot anti-spam trap */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="kara-website-trap">Website</label>
                  <input
                    id="kara-website-trap"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="kara-name" className="block text-xs font-semibold text-slate-700">
                      {lang === 'fr' ? 'Nom du médecin traitant *' : 'اسم الطبيب الموجه *'}
                    </label>
                    <input
                      id="kara-name"
                      type="text"
                      required
                      maxLength={120}
                      value={form.fullName}
                      onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder={lang === 'fr' ? 'Dr. Karim Benali' : 'د. كريم بن علي'}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="kara-phone" className="block text-xs font-semibold text-slate-700">
                      {lang === 'fr' ? 'Téléphone *' : 'رقم الهاتف *'}
                    </label>
                    <input
                      id="kara-phone"
                      type="tel"
                      dir="ltr"
                      required
                      maxLength={30}
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="0660000000"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B] tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="kara-email" className="block text-xs font-semibold text-slate-700">
                      {lang === 'fr' ? 'E-mail du médecin (optionnel)' : 'البريد الإلكتروني للطبيب (اختياري)'}
                    </label>
                    <input
                      id="kara-email"
                      type="email"
                      dir="ltr"
                      maxLength={160}
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="dr.nom@exemple.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="kara-dept" className="block text-xs font-semibold text-slate-700">
                      {lang === 'fr' ? 'Département concerné *' : 'القسم المعني *'}
                    </label>
                    <select
                      id="kara-dept"
                      value={form.departmentId}
                      onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="kara-practice"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {lang === 'fr'
                      ? 'Structure / Wilaya d’origine du médecin *'
                      : 'المؤسسة الصحية / ولاية الطبيب *'}
                  </label>
                  <input
                    id="kara-practice"
                    type="text"
                    required
                    maxLength={160}
                    value={form.doctorPractice}
                    onChange={(e) => setForm((p) => ({ ...p, doctorPractice: e.target.value }))}
                    placeholder={
                      lang === 'fr'
                        ? 'Ex. Cabinet Cardiologie — Tlemcen'
                        : 'مثال: عيادة أمراض القلب — تلمسان'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="kara-notes" className="block text-xs font-semibold text-slate-700">
                    {lang === 'fr'
                      ? 'Résumé clinique, examens disponibles et degré d’urgence *'
                      : 'ملخص الحالة السريرية والفحوصات المتوفرة ودرجة الاستعجال *'}
                  </label>
                  <textarea
                    id="kara-notes"
                    rows={3}
                    required
                    maxLength={2000}
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder={
                      lang === 'fr'
                        ? 'Indiquez uniquement les éléments cliniques utiles au triage (sans numéro de sécurité sociale ni pièces sensibles).'
                        : 'اكتب المعطيات السريرية الأساسية للتوجيه فقط دون إدراج بيانات تعريف حساسة.'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                  />
                </div>

                {/* Medical Privacy & Consent Check */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                  <label
                    htmlFor="kara-consent"
                    className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed cursor-pointer"
                  >
                    <input
                      id="kara-consent"
                      type="checkbox"
                      checked={form.consentAccepted}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, consentAccepted: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1E2B7B] focus:ring-[#1E2B7B] shrink-0"
                    />
                    <span>
                      {lang === 'fr'
                        ? 'Je confirme disposer de l’accord du patient pour cette orientation et m’engage à ne pas transmettre de données médicales hautement confidentielles sans accord préalable de la clinique.'
                        : 'أؤكد موافقة المريض على هذه الإحالة وألتزم بعدم إرسال معلومات صحية حساسة عبر البريد الإلكتروني دون موافقة العيادة.'}
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1E2B7B] shrink-0" />
                    <span>
                      {lang === 'fr'
                        ? 'Transmission sécurisée via le serveur de la clinique.'
                        : 'إرسال آمن ومشفّر عبر خادم العيادة دون كشف عناوين البريد.'}
                    </span>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs font-medium text-[#B91C1C]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-3 text-sm font-medium text-white bg-[#1E2B7B] hover:bg-[#162060] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {submitting
                      ? lang === 'fr'
                        ? 'Envoi en cours...'
                        : 'جاري الإرسال...'
                      : lang === 'fr'
                      ? 'Envoyer l’orientation médicale'
                      : 'إرسال طلب إحالة المريض'}
                  </button>
                  <span className="text-xs text-slate-500">
                    {lang === 'fr'
                      ? 'Réponse par notre secrétariat sous 24h ouvrées.'
                      : 'يتم الرد من طرف الأمانة الطبية خلال ساعات العمل.'}
                  </span>
                </div>
              </form>
            )}
          </div>

          {/* Contact & Coordinates Column */}
          <div className="lg:col-span-5 space-y-5">
            {/* 24/7 Vital Emergency Card */}
            <div className="bg-white border border-red-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B91C1C]">
                <PhoneCall className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'fr'
                    ? 'Urgence Vitale Cardio-Thoracique · 24h/24 & 7j/7'
                    : 'طوارئ القلب والصدر الحيوية · 24/24 طوال الأسبوع'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {CLINIC_INFO.emergencyPhones.map((num) => (
                  <a
                    key={num}
                    href={`tel:${num}`}
                    className="text-xl font-bold text-slate-900 hover:text-[#B91C1C] tabular-nums"
                  >
                    <bdi dir="ltr">{num}</bdi>
                  </a>
                ))}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {lang === 'fr'
                  ? 'En cas d’urgence vitale ou de douleur thoracique aiguë, contactez directement cette ligne dédiée ou présentez-vous immédiatement.'
                  : 'في حالة الطوارئ الحيوية أو ألم الصدر الحاد، اتصل مباشرة بهذا الرقم أو توجه فوراً إلى مصلحة الاستعجالات.'}
              </p>
            </div>

            {/* Address, Administration & Emails */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                {lang === 'fr' ? 'Coordonnées & Accès' : 'معلومات الاتصال والموقع'}
              </h3>

              <div className="space-y-3.5 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#1E2B7B] shrink-0 mt-1" />
                  <div>
                    <div className="font-medium text-slate-900">{CLINIC_INFO.address[lang]}</div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                      <Bus className="w-3.5 h-3.5 shrink-0" />
                      <span>{CLINIC_INFO.transit[lang]}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#1E2B7B] shrink-0 mt-1" />
                  <div>
                    <div className="font-medium text-slate-900">
                      {CLINIC_INFO.secretariatHours[lang]}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      {CLINIC_INFO.adminPhones.map((num, idx) => (
                        <span key={num} className="inline-flex items-center gap-2">
                          {idx > 0 && <span aria-hidden="true">/</span>}
                          <a
                            href={`tel:${num}`}
                            className="hover:text-[#1E2B7B] hover:underline tabular-nums"
                          >
                            <bdi dir="ltr">{num}</bdi>
                          </a>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#1E2B7B] shrink-0 mt-1" />
                  <div className="space-y-1 text-xs sm:text-sm" dir="ltr">
                    {CLINIC_INFO.emails.map((email) => (
                      <a
                        key={email}
                        href={`mailto:${email}`}
                        className="block text-[#1E2B7B] hover:underline"
                      >
                        {email}
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <a
                  href={CLINIC_INFO.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#1E2B7B] bg-slate-50 hover:bg-[#1E2B7B] hover:text-white border border-slate-200 hover:border-[#1E2B7B] rounded-lg transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'fr'
                      ? 'Localisation · Ouvrir dans Google Maps'
                      : 'موقع العيادة · فتح الاتجاهات على الخريطة'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
