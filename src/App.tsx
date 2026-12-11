import { useEffect, useState } from 'react';
import { Lang } from './data/clinicData';
import { Header } from './components/Header';
import { HeroAndHeritage } from './components/HeroAndHeritage';
import { DepartmentsSection } from './components/DepartmentsSection';
import { TeamAndPublications } from './components/TeamAndPublications';
import { PatientGuideSection } from './components/PatientGuideSection';
import { BookingAndContact } from './components/BookingAndContact';
import { BookingPage } from './components/BookingPage';
import { AdminDashboard } from './components/AdminDashboard';
import { Footer } from './components/Footer';

type ActivePage = 'home' | 'booking' | 'admin';

const BOOKING_HASH = '#/rendez-vous';
const ADMIN_HASH = '#/admin';
const ADMIN_PATH = '/admin';

function resolvePageFromLocation(): ActivePage {
  if (typeof window === 'undefined') return 'home';
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === ADMIN_PATH || window.location.hash === ADMIN_HASH) {
    return 'admin';
  }
  if (window.location.hash === BOOKING_HASH) {
    return 'booking';
  }
  return 'home';
}

export default function App() {
  const [lang, setLang] = useState<Lang>('fr');
  const [page, setPage] = useState<ActivePage>(() => resolvePageFromLocation());
  const [bookingMode, setBookingMode] = useState<'patient' | 'doctor'>('patient');
  const [selectedDepartmentId] = useState<string>('chirurgie');

  useEffect(() => {
    const syncLocation = () => {
      setPage(resolvePageFromLocation());
    };
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (page === 'admin') {
      document.title =
        lang === 'ar'
          ? 'لوحة إدارة الإحالات — عيادة كارا وهران'
          : 'Portail Staff · Orientations — Clinique KARA Oran';
    } else if (page === 'booking') {
      document.title =
        lang === 'ar'
          ? 'حجز موعد — عيادة كارا وهران'
          : 'Prendre rendez-vous — Clinique KARA Oran';
    } else {
      document.title =
        lang === 'ar'
          ? 'عيادة كارا وهران — طب وجراحة القلب والأوعية الدموية'
          : 'Clinique KARA Oran — Cardiologie & Chirurgie Cardiovasculaire';
    }
  }, [lang, page]);

  const openBookingPage = () => {
    setPage('booking');
    const targetUrl = `/${BOOKING_HASH}`;
    if (window.location.pathname !== '/' || window.location.hash !== BOOKING_HASH) {
      window.history.pushState(null, '', targetUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAdminPage = () => {
    setPage('admin');
    if (window.location.pathname !== ADMIN_PATH) {
      window.history.pushState(null, '', ADMIN_PATH);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateHomeSection = (sectionHash: string, mode?: 'patient' | 'doctor') => {
    if (mode) {
      setBookingMode(mode);
    }
    const cleanId = sectionHash.replace(/^#/, '');

    if (page !== 'home') {
      setPage('home');
      const target = sectionHash && sectionHash !== '#top' ? `/${sectionHash}` : '/';
      window.history.pushState(null, '', target);
      window.setTimeout(() => {
        if (!cleanId || cleanId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(cleanId)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
      return;
    }

    if (!cleanId || cleanId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      document.getElementById(cleanId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (page === 'admin') {
    return (
      <AdminDashboard
        lang={lang}
        onChangeLang={setLang}
        onBackSite={() => navigateHomeSection('#top')}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-slate-900">
      <Header
        lang={lang}
        onChangeLang={setLang}
        onOpenBooking={openBookingPage}
        onNavigateSection={(href) => navigateHomeSection(href)}
      />

      <main className="flex-1">
        {page === 'booking' ? (
          <BookingPage
            lang={lang}
            onBackHome={() => navigateHomeSection('#top')}
            onOpenDoctorReferral={() => navigateHomeSection('#contact', 'doctor')}
          />
        ) : (
          <>
            <HeroAndHeritage
              lang={lang}
              onOpenBooking={(mode) => {
                if (mode === 'doctor') {
                  navigateHomeSection('#contact', 'doctor');
                } else {
                  openBookingPage();
                }
              }}
            />
            <DepartmentsSection lang={lang} onOpenBooking={openBookingPage} />
            <TeamAndPublications lang={lang} />
            <PatientGuideSection lang={lang} />
            <BookingAndContact
              lang={lang}
              bookingMode={bookingMode}
              onChangeMode={setBookingMode}
              selectedDepartmentId={selectedDepartmentId}
              onOpenBookingPage={openBookingPage}
            />
          </>
        )}
      </main>

      <Footer
        lang={lang}
        onChangeLang={setLang}
        onNavigateSection={(href) => navigateHomeSection(href)}
        onOpenBooking={openBookingPage}
        onOpenAdmin={openAdminPage}
      />
    </div>
  );
}
