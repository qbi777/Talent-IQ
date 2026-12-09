import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginView } from './components/AdminLoginView';
import { AppleAmbientBackdrop } from './components/AppleAmbientBackdrop';
import { HomePage } from './components/HomePage';
import { LoginParticleIntro } from './components/LoginParticleIntro';
import { StudentPortal } from './components/StudentPortal';
import {
  checkAuthStatus,
  getCurrentAdmin,
  loginAdmin,
  logoutAdmin,
  touchAuthSession,
  type AdminUser,
} from './services/authSession';
import { AppearanceProvider } from './services/appearanceSettings';

type AppRoute =
  | { type: 'home' }
  | { type: 'admin' }
  | { type: 'student'; slug: string; hash?: string };

function parseLocationRoute(): AppRoute {
  const pathMatch = window.location.pathname.match(/^\/exam\/([^/?#]+)/);
  if (pathMatch && pathMatch[1]) {
    return {
      type: 'student',
      slug: decodeURIComponent(pathMatch[1]),
      hash: window.location.hash || undefined,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('exam');
  if (querySlug && querySlug.trim()) {
    return {
      type: 'student',
      slug: querySlug.trim(),
      hash: window.location.hash || undefined,
    };
  }
  if (window.location.pathname.startsWith('/admin')) {
    return { type: 'admin' };
  }
  return { type: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loginIntroActive, setLoginIntroActive] = useState(false);
  const [introScattering, setIntroScattering] = useState(false);

  const navigate = useCallback((nextRoute: AppRoute) => {
    let targetUrl = '/';
    if (nextRoute.type === 'admin') {
      targetUrl = '/admin';
    } else if (nextRoute.type === 'student') {
      targetUrl = `/exam/${encodeURIComponent(nextRoute.slug)}${nextRoute.hash || ''}`;
    }
    if (
      window.location.pathname + window.location.search + window.location.hash !==
      targetUrl
    ) {
      window.history.pushState(null, '', targetUrl);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocationRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route.type === 'student') return;
    let active = true;
    checkAuthStatus()
      .then((status) => {
        if (!active) return;
        setUser(status.user);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, [route.type]);

  // Keep the 30-minute cached admin session active during usage and enforce expiry/sign-out sync
  useEffect(() => {
    if (!user) return;
    let lastTouch = Date.now();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouch >= 20_000) {
        lastTouch = now;
        touchAuthSession();
      }
    };
    const verifyInterval = window.setInterval(() => {
      const current = getCurrentAdmin();
      if (!current) {
        setUser(null);
      }
    }, 15_000);
    const handleStorage = () => {
      const current = getCurrentAdmin();
      if (!current) {
        setUser(null);
      }
    };
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('focus', handleActivity);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.clearInterval(verifyInterval);
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('focus', handleActivity);
      window.removeEventListener('storage', handleStorage);
    };
  }, [user]);

  const handleLogin = async (email: string, passcode: string, facultyId: string) => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const admin = await loginAdmin(email, passcode, facultyId);
      setIntroScattering(false);
      setLoginIntroActive(true);
      setUser(admin);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid credentials.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    logoutAdmin();
    setLoginIntroActive(false);
    setIntroScattering(false);
    setUser(null);
    setAuthError(null);
    navigate({ type: 'home' });
  };

  let content = null;

  if (route.type === 'student') {
    content = (
      <StudentPortal
        key={`${route.slug}:${route.hash || ''}`}
        slug={route.slug}
        onBackHome={() => navigate({ type: 'home' })}
      />
    );
  } else if (route.type === 'home') {
    content = (
      <HomePage
        isAdminSignedIn={Boolean(user)}
        adminEmail={user?.email}
        onOpenAdmin={() => navigate({ type: 'admin' })}
        onOpenExamSlug={(slug, hash) => navigate({ type: 'student', slug, hash })}
      />
    );
  } else if (!authReady) {
    content = (
      <div className="min-h-screen flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
        Initializing Talent-IQ...
      </div>
    );
  } else if (!user) {
    content = (
      <AdminLoginView
        onLogin={handleLogin}
        onBackHome={() => navigate({ type: 'home' })}
        isLoading={isLoggingIn}
        error={authError}
      />
    );
  } else {
    content = (
      <AdminDashboard
        user={user}
        onSignOut={handleSignOut}
        onGoHome={() => navigate({ type: 'home' })}
      />
    );
  }

  const stageClassName = loginIntroActive
    ? introScattering
      ? 'relative z-10 min-h-screen tiq-intro-crystallizing'
      : 'relative z-10 min-h-screen tiq-intro-holding'
    : 'relative z-10 min-h-screen';

  return (
    <AppearanceProvider>
      <div className="relative isolate min-h-screen">
        <AppleAmbientBackdrop />
        <div data-intro-stage="true" className={stageClassName}>
          {content}
        </div>
        <LoginParticleIntro
          isOpen={loginIntroActive}
          onScatterStart={() => setIntroScattering(true)}
          onComplete={() => {
            setLoginIntroActive(false);
            setIntroScattering(false);
          }}
        />
      </div>
    </AppearanceProvider>
  );
}
