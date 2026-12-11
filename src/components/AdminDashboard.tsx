import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Lock,
  LogOut,
  Mail,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { ASSETS, Lang } from '../data/clinicData';
import {
  supabase,
  type ReferralRecord,
  type ReferralStatus,
} from '../lib/supabase';

interface AdminDashboardProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onBackSite: () => void;
}

const STATUS_META: Record<
  ReferralStatus,
  {
    fr: string;
    ar: string;
    badgeClass: string;
  }
> = {
  new: {
    fr: 'Nouvelle',
    ar: 'جديدة',
    badgeClass: 'bg-blue-50 text-[#1E2B7B] border-blue-200',
  },
  reviewing: {
    fr: 'En cours d’examen',
    ar: 'قيد المراجعة',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  contacted: {
    fr: 'Contacté',
    ar: 'تم التواصل',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  completed: {
    fr: 'Complétée',
    ar: 'مكتملة',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export function AdminDashboard({
  lang,
  onChangeLang,
  onBackSite,
}: AdminDashboardProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Staff authorization + referrals state
  const [isAuthorizedStaff, setIsAuthorizedStaff] = useState<boolean | null>(null);
  const [staffRole, setStaffRole] = useState<string>('staff');
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [loadingReferrals, setLoadingReferrals] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters & active item state
  const [statusFilter, setStatusFilter] = useState<'all' | ReferralStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Draft edits for the currently selected referral
  const [draftStatus, setDraftStatus] = useState<ReferralStatus>('new');
  const [draftNotes, setDraftNotes] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Delete confirmation & feedback state
  const [deleteTarget, setDeleteTarget] = useState<ReferralRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const BackArrow = lang === 'ar' ? ArrowRight : ArrowLeft;

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setAuthReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadReferrals = useCallback(
    async (activeSession: Session) => {
      setLoadingReferrals(true);
      setFetchError(null);

      try {
        const { data: staffRow, error: staffErr } = await supabase
          .from('staff_users')
          .select('user_id, role')
          .eq('user_id', activeSession.user.id)
          .maybeSingle();

        if (staffErr) {
          setIsAuthorizedStaff(false);
          setReferrals([]);
          setFetchError(
            lang === 'ar'
              ? 'تعذر التحقق من صلاحيات الموظف. تأكد من تشغيل ملف SQL الخاص بـ Supabase.'
              : 'Impossible de vérifier l’autorisation du personnel. Vérifiez la configuration Supabase.'
          );
          return;
        }

        if (!staffRow) {
          setIsAuthorizedStaff(false);
          setReferrals([]);
          return;
        }

        setIsAuthorizedStaff(true);
        setStaffRole(staffRow.role || 'staff');

        const { data, error } = await supabase
          .from('referrals')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) {
          setFetchError(
            lang === 'ar'
              ? 'تعذر تحميل قائمة الإحالات من قاعدة البيانات.'
              : 'Impossible de charger les orientations depuis la base de données.'
          );
          return;
        }

        const list = (data as ReferralRecord[]) || [];
        setReferrals(list);
        setSelectedId((prev) => {
          if (list.length === 0) return null;
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list[0].id;
        });
      } catch {
        setFetchError(
          lang === 'ar'
            ? 'حدث خطأ أثناء الاتصال بقاعدة البيانات.'
            : 'Erreur de connexion à la base de données.'
        );
      } finally {
        setLoadingReferrals(false);
      }
    },
    [lang]
  );

  useEffect(() => {
    if (session) {
      loadReferrals(session);
    } else {
      setIsAuthorizedStaff(null);
      setReferrals([]);
      setSelectedId(null);
    }
  }, [session, loadReferrals]);

  const selectedReferral = useMemo(
    () => referrals.find((r) => r.id === selectedId) || null,
    [referrals, selectedId]
  );

  useEffect(() => {
    if (selectedReferral) {
      setDraftStatus(selectedReferral.status);
      setDraftNotes(selectedReferral.staff_notes || '');
      setSaveMessage(null);
      setSaveError(null);
    }
  }, [selectedReferral]);

  const counts = useMemo(() => {
    const base = { all: referrals.length, new: 0, reviewing: 0, contacted: 0, completed: 0 };
    for (const item of referrals) {
      if (item.status in base) {
        base[item.status] += 1;
      }
    }
    return base;
  }, [referrals]);

  const filteredReferrals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return referrals.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.ref_code.toLowerCase().includes(q) ||
        item.doctor_name.toLowerCase().includes(q) ||
        item.doctor_practice.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.department_name.toLowerCase().includes(q) ||
        item.clinical_summary.toLowerCase().includes(q)
      );
    });
  }, [referrals, searchQuery, statusFilter]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLoginError(
        lang === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور.'
          : 'Veuillez saisir votre e-mail et votre mot de passe.'
      );
      return;
    }

    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (msg.includes('email not confirmed')) {
          setLoginError(
            lang === 'ar'
              ? 'البريد الإلكتروني غير مؤكد في Supabase Auth. افتح Authentication → Users وفعّل تأكيد الحساب (Confirm user).'
              : 'E-mail non confirmé dans Supabase Auth. Activez la confirmation du compte dans Authentication → Users.'
          );
        } else if (msg.includes('invalid api key')) {
          setLoginError(
            lang === 'ar'
              ? 'مفتاح Supabase العام غير صالح (VITE_SUPABASE_PUBLISHABLE_KEY).'
              : 'Clé API Supabase invalide (VITE_SUPABASE_PUBLISHABLE_KEY).'
          );
        } else if (msg.includes('too many requests') || msg.includes('rate limit')) {
          setLoginError(
            lang === 'ar'
              ? 'تمت محاولات دخول متكررة. يرجى الانتظار قليلاً ثم إعادة المحاولة.'
              : 'Trop de tentatives de connexion. Veuillez patienter avant de réessayer.'
          );
        } else {
          setLoginError(
            lang === 'ar'
              ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة، أو الحساب غير منشأ في Supabase.'
              : 'Identifiants invalides ou compte non activé.'
          );
        }
      }
    } catch {
      setLoginError(
        lang === 'ar'
          ? 'تعذر الاتصال بنظام تسجيل الدخول.'
          : 'Impossible de joindre le service d’authentification.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setPassword('');
    setReferrals([]);
    setIsAuthorizedStaff(null);
  };

  const handleSaveUpdate = async () => {
    if (!selectedReferral || !session) return;
    setSavingUpdate(true);
    setSaveMessage(null);
    setSaveError(null);

    try {
      const { data, error } = await supabase
        .from('referrals')
        .update({
          status: draftStatus,
          staff_notes: draftNotes.trim(),
          reviewed_by: session.user.id,
        })
        .eq('id', selectedReferral.id)
        .select()
        .single();

      if (error || !data) {
        setSaveError(
          lang === 'ar'
            ? 'تعذر حفظ التحديث. تحقق من الصلاحيات أو حاول مجدداً.'
            : 'Impossible d’enregistrer la mise à jour.'
        );
        return;
      }

      const updated = data as ReferralRecord;
      setReferrals((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setSaveMessage(
        lang === 'ar'
          ? 'تم تحديث حالة الإحالة بنجاح.'
          : 'Statut et notes mis à jour avec succès.'
      );
    } catch {
      setSaveError(
        lang === 'ar'
          ? 'حدث خطأ أثناء الحفظ.'
          : 'Erreur réseau lors de l’enregistrement.'
      );
    } finally {
      setSavingUpdate(false);
    }
  };

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingId) {
        setDeleteTarget(null);
        setDeleteError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, deletingId]);

  const openDeleteConfirm = (item: ReferralRecord) => {
    setDeleteError(null);
    setActionNotice(null);
    setDeleteTarget(item);
  };

  const closeDeleteConfirm = () => {
    if (deletingId) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !session?.access_token || deletingId) return;

    const target = deleteTarget;
    setDeletingId(target.id);
    setDeleteError(null);
    setActionNotice(null);

    try {
      const response = await fetch(
        `/api/referrals/${encodeURIComponent(target.id)}?lang=${lang}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'X-Lang': lang,
          },
        }
      );

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await response.json().catch(() => null)) as {
            ok?: boolean;
            deletedId?: string;
            message?: string;
          } | null)
        : null;

      if (!response.ok || !data?.ok || data.deletedId !== target.id) {
        const errMsg =
          data?.message ||
          (lang === 'ar'
            ? `تعذر حذف الطلب (HTTP ${response.status}). لم يتم حذف أي بيانات.`
            : `Impossible de supprimer la demande (HTTP ${response.status}). Aucune donnée n’a été supprimée.`);
        setDeleteError(errMsg);
        setActionNotice({ type: 'error', text: errMsg });
        return;
      }

      setReferrals((prev) => {
        const next = prev.filter((r) => r.id !== target.id);
        setSelectedId((curr) => {
          if (curr !== target.id) return curr;
          return next.length > 0 ? next[0].id : null;
        });
        return next;
      });

      setDeleteTarget(null);
      setDeleteError(null);
      setActionNotice({
        type: 'success',
        text:
          data.message ||
          (lang === 'ar'
            ? `تم حذف الطلب ${target.ref_code} نهائياً بنجاح.`
            : `La demande ${target.ref_code} a été supprimée définitivement.`),
      });
    } catch {
      const netErr =
        lang === 'ar'
          ? 'تعذر الاتصال بالخادم أثناء محاولة الحذف. يرجى المحاولة مرة أخرى.'
          : 'Erreur réseau lors de la suppression. Veuillez réessayer.';
      setDeleteError(netErr);
      setActionNotice({ type: 'error', text: netErr });
    } finally {
      setDeletingId(null);
    }
  };

  const formatDateTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-slate-900">
      {/* Top Staff Portal Header */}
      <header className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ASSETS.logo}
              alt="Clinique KARA Oran"
              className="h-8 w-auto object-contain bg-white rounded px-1.5 py-0.5 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                {lang === 'ar'
                  ? 'لوحة إدارة إحالات المرضى — عيادة كارا'
                  : 'Portail Staff · Orientations Médicales — Clinique KARA'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label={lang === 'fr' ? 'Langue' : 'اللغة'}
              className="inline-flex items-center p-0.5 bg-slate-800 rounded-md"
            >
              <button
                type="button"
                onClick={() => onChangeLang('fr')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  lang === 'fr'
                    ? 'bg-white text-[#0F172A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  lang === 'ar'
                    ? 'bg-white text-[#0F172A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                AR
              </button>
            </div>

            <button
              type="button"
              onClick={onBackSite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <BackArrow className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ar' ? 'الموقع الرئيسي' : 'Site public'}</span>
            </button>

            {session && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-200 hover:text-white bg-red-950/60 hover:bg-red-900 border border-red-800/60 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {!authReady ? (
          <div className="py-16 text-center text-sm text-slate-500">
            {lang === 'ar' ? 'جاري التحقق من الجلسة...' : 'Vérification de la session...'}
          </div>
        ) : !session ? (
          /* Staff Authentication Gate */
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E2B7B]">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar' ? 'دخول الطاقم الطبي والإداري' : 'Accès réservé au personnel'}
                </span>
              </div>
              <h1 className="font-editorial text-2xl font-semibold text-slate-900">
                {lang === 'ar' ? 'تسجيل الدخول إلى لوحة التحكم' : 'Connexion à l’espace /admin'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {lang === 'ar'
                  ? 'بيانات إحالات المرضى محمية. يرجى تسجيل الدخول بحساب الموظف المعتمد.'
                  : 'Les orientations médicales sont protégées. Connectez-vous avec votre compte staff autorisé.'}
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="staff-email" className="block text-xs font-semibold text-slate-700">
                  {lang === 'ar' ? 'البريد الإلكتروني المهني' : 'E-mail professionnel'}
                </label>
                <input
                  id="staff-email"
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@karaclinique.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="staff-password" className="block text-xs font-semibold text-slate-700">
                  {lang === 'ar' ? 'كلمة المرور' : 'Mot de passe'}
                </label>
                <input
                  id="staff-password"
                  type="password"
                  dir="ltr"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                />
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-xs font-medium text-[#B91C1C]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#1E2B7B] hover:bg-[#162060] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {loginLoading
                  ? lang === 'ar'
                    ? 'جاري تسجيل الدخول...'
                    : 'Connexion en cours...'
                  : lang === 'ar'
                  ? 'تسجيل الدخول'
                  : 'Se connecter'}
              </button>
            </form>
          </div>
        ) : isAuthorizedStaff === false ? (
          /* Authenticated user NOT in staff_users allowlist */
          <div className="max-w-lg mx-auto bg-white border border-red-200 rounded-2xl p-7 text-center space-y-4">
            <ShieldAlert className="w-10 h-10 text-[#B91C1C] mx-auto" />
            <h1 className="font-editorial text-xl font-semibold text-slate-900">
              {lang === 'ar' ? 'حساب غير مخول للوصول' : 'Compte non autorisé'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {fetchError ||
                (lang === 'ar'
                  ? 'تم التحقق من الحساب، لكنه غير مدرج ضمن قائمة موظفي العيادة المخولين بالاطلاع على ملفات الإحالة.'
                  : 'Ce compte est authentifié mais ne figure pas dans la liste des membres autorisés de la clinique.')}
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Se déconnecter'}</span>
            </button>
          </div>
        ) : (
          /* Authorized Staff Referrals Workspace */
          <div className="space-y-6">
            {/* Header & Refresh */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#1E2B7B]">
                  {session.user.email} · {staffRole.toUpperCase()}
                </p>
                <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900">
                  {lang === 'ar'
                    ? 'إدارة إحالات المرضى الواردة'
                    : 'Suivi des orientations médicales'}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => loadReferrals(session)}
                disabled={loadingReferrals}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingReferrals ? 'animate-spin' : ''}`}
                />
                <span>{lang === 'ar' ? 'تحديث القائمة' : 'Actualiser'}</span>
              </button>
            </div>

            {/* KPI Status Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(
                [
                  { key: 'all', fr: 'Toutes', ar: 'الكل', count: counts.all },
                  { key: 'new', fr: 'Nouvelles', ar: 'جديدة', count: counts.new },
                  {
                    key: 'reviewing',
                    fr: 'En révision',
                    ar: 'قيد المراجعة',
                    count: counts.reviewing,
                  },
                  {
                    key: 'contacted',
                    fr: 'Contactées',
                    ar: 'تم التواصل',
                    count: counts.contacted,
                  },
                  {
                    key: 'completed',
                    fr: 'Complétées',
                    ar: 'مكتملة',
                    count: counts.completed,
                  },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`text-start p-4 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E2B7B] text-white border-[#1E2B7B]'
                        : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`text-2xl font-bold tabular-nums ${
                        active ? 'text-white' : 'text-[#1E2B7B]'
                      }`}
                    >
                      {tab.count}
                    </div>
                    <div
                      className={`text-xs font-medium mt-1 ${
                        active ? 'text-blue-100' : 'text-slate-600'
                      }`}
                    >
                      {tab[lang]}
                    </div>
                  </button>
                );
              })}
            </div>

            {fetchError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-xs sm:text-sm text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{fetchError}</span>
              </div>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'بحث برقم المرجع، اسم الطبيب، الهاتف أو الملخص...'
                    : 'Rechercher par référence, médecin, structure, téléphone...'
                }
                className="w-full ps-10 pe-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E2B7B]"
              />
            </div>

            {actionNotice && (
              <div
                role={actionNotice.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl p-4 border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
                  actionNotice.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-[#B91C1C]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {actionNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{actionNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Fermer'}
                  className="p-1 rounded hover:bg-black/5 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Split List & Details Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Referrals List */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                {loadingReferrals && referrals.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {lang === 'ar' ? 'جاري تحميل الإحالات...' : 'Chargement des dossiers...'}
                  </div>
                ) : filteredReferrals.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 space-y-2">
                    <ClipboardList className="w-7 h-7 text-slate-300 mx-auto" />
                    <div>
                      {lang === 'ar'
                        ? 'لا توجد إحالات مطابقة للبحث الحالي.'
                        : 'Aucune orientation médicale trouvée.'}
                    </div>
                  </div>
                ) : (
                  filteredReferrals.map((item) => {
                    const isSelected = item.id === selectedId;
                    const meta = STATUS_META[item.status];
                    return (
                      <div
                        key={item.id}
                        className={`flex items-stretch justify-between gap-2 transition-colors ${
                          isSelected ? 'bg-slate-50' : 'bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="flex-1 min-w-0 text-start p-4 space-y-2 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              dir="ltr"
                              className="text-xs font-semibold text-[#1E2B7B] tabular-nums"
                            >
                              {item.ref_code}
                            </span>
                            <span
                              className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${meta.badgeClass}`}
                            >
                              {meta[lang]}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.doctor_name}
                          </div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>{item.department_name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.doctor_practice}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatDateTime(item.created_at)}
                          </div>
                        </button>

                        <div className="flex items-start pt-3.5 pe-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDeleteConfirm(item)}
                            disabled={deletingId === item.id}
                            aria-label={
                              lang === 'ar'
                                ? `حذف الطلب ${item.ref_code}`
                                : `Supprimer la demande ${item.ref_code}`
                            }
                            title={lang === 'ar' ? 'حذف الطلب' : 'Supprimer la demande'}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{lang === 'ar' ? 'حذف' : 'Supprimer'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Referral Detail & Status Management Panel */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                {!selectedReferral ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    {lang === 'ar'
                      ? 'اختر إحالة من القائمة لعرض تفاصيلها وتحديث حالتها.'
                      : 'Sélectionnez une orientation dans la liste pour consulter ses détails.'}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                      <div className="space-y-1">
                        <div
                          dir="ltr"
                          className="text-xs font-semibold text-[#1E2B7B] tabular-nums inline-block"
                        >
                          {selectedReferral.ref_code}
                        </div>
                        <h2 className="font-editorial text-xl font-semibold text-slate-900">
                          {selectedReferral.doctor_name}
                        </h2>
                        <div className="text-xs text-slate-500">
                          {formatDateTime(selectedReferral.created_at)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`inline-block px-3 py-1 text-xs font-semibold border rounded-md whitespace-nowrap ${
                            STATUS_META[selectedReferral.status].badgeClass
                          }`}
                        >
                          {STATUS_META[selectedReferral.status][lang]}
                        </span>

                        <button
                          type="button"
                          onClick={() => openDeleteConfirm(selectedReferral)}
                          disabled={deletingId === selectedReferral.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{lang === 'ar' ? 'حذف الطلب' : 'Supprimer'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <PhoneCall className="w-3.5 h-3.5 text-[#1E2B7B]" />
                          <span>{lang === 'ar' ? 'الهاتف' : 'Téléphone'}</span>
                        </div>
                        <a
                          href={`tel:${selectedReferral.phone.replace(/\s/g, '')}`}
                          className="font-semibold text-[#1E2B7B] hover:underline tabular-nums inline-block"
                        >
                          <bdi dir="ltr">{selectedReferral.phone}</bdi>
                        </a>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#1E2B7B]" />
                          <span>{lang === 'ar' ? 'البريد الإلكتروني' : 'E-mail'}</span>
                        </div>
                        {selectedReferral.doctor_email ? (
                          <a
                            href={`mailto:${selectedReferral.doctor_email}`}
                            dir="ltr"
                            className="text-slate-900 hover:text-[#1E2B7B] hover:underline inline-block"
                          >
                            {selectedReferral.doctor_email}
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5 text-[#1E2B7B]" />
                          <span>{lang === 'ar' ? 'القسم المطلوب' : 'Département'}</span>
                        </div>
                        <div className="font-medium text-slate-900">
                          {selectedReferral.department_name}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#1E2B7B]" />
                          <span>{lang === 'ar' ? 'المؤسسة / الولاية' : 'Structure / Wilaya'}</span>
                        </div>
                        <div className="font-medium text-slate-900">
                          {selectedReferral.doctor_practice}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="text-xs font-semibold text-slate-700">
                        {lang === 'ar'
                          ? 'الملخص السريري ودرجة الاستعجال'
                          : 'Résumé clinique & degré d’urgence'}
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {selectedReferral.clinical_summary}
                      </div>
                    </div>

                    {/* Status Workflow & Internal Notes */}
                    <div className="space-y-4 pt-4 border-t border-slate-200">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="admin-status-select"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {lang === 'ar' ? 'تحديث حالة الإحالة' : 'Statut de l’orientation'}
                          </label>
                          <select
                            id="admin-status-select"
                            value={draftStatus}
                            onChange={(e) => setDraftStatus(e.target.value as ReferralStatus)}
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                          >
                            <option value="new">{STATUS_META.new[lang]}</option>
                            <option value="reviewing">{STATUS_META.reviewing[lang]}</option>
                            <option value="contacted">{STATUS_META.contacted[lang]}</option>
                            <option value="completed">{STATUS_META.completed[lang]}</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="admin-staff-notes"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          {lang === 'ar'
                            ? 'ملاحظات المتابعة الداخلية (خاصة بالطاقم)'
                            : 'Notes internes de suivi (réservées au staff)'}
                        </label>
                        <textarea
                          id="admin-staff-notes"
                          rows={3}
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder={
                            lang === 'ar'
                              ? 'مثال: تم التواصل مع الطبيب الموجه وتحديد موعد الفحص...'
                              : 'Ex. Médecin recontacté, créneau d’évaluation confirmé...'
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E2B7B]"
                        />
                      </div>

                      {saveMessage && (
                        <div
                          role="status"
                          className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2 text-xs font-medium text-emerald-800"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{saveMessage}</span>
                        </div>
                      )}

                      {saveError && (
                        <div
                          role="alert"
                          className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-2 text-xs font-medium text-[#B91C1C]"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{saveError}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={handleSaveUpdate}
                          disabled={savingUpdate}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E2B7B] hover:bg-[#162060] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {savingUpdate
                            ? lang === 'ar'
                              ? 'جاري الحفظ...'
                              : 'Enregistrement...'
                            : lang === 'ar'
                            ? 'حفظ التحديث'
                            : 'Enregistrer la mise à jour'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={closeDeleteConfirm}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-[#B91C1C] flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2
                    id="delete-confirm-title"
                    className="font-editorial text-lg font-semibold text-slate-900"
                  >
                    {lang === 'ar'
                      ? 'تأكيد حذف الطلب نهائياً'
                      : 'Confirmer la suppression définitive'}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'ar'
                      ? 'سيتم حذف هذا الطلب نهائياً من قاعدة بيانات العيادة ولا يمكن التراجع عن هذه العملية.'
                      : 'Cette demande sera supprimée définitivement de la base de données. Cette action est irréversible.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDeleteConfirm}
                disabled={Boolean(deletingId)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-[#1E2B7B] tabular-nums">
                <bdi dir="ltr">{deleteTarget.ref_code}</bdi>
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {deleteTarget.doctor_name}
              </div>
              <div className="text-slate-600">
                {deleteTarget.department_name} · {deleteTarget.doctor_practice}
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-xs font-medium text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={closeDeleteConfirm}
                disabled={Boolean(deletingId)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {lang === 'ar' ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(deletingId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>
                  {deletingId
                    ? lang === 'ar'
                      ? 'جاري الحذف...'
                      : 'Suppression...'
                    : lang === 'ar'
                    ? 'تأكيد الحذف'
                    : 'Confirmer la suppression'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
