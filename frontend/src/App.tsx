import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginView } from './components/AdminLoginView';
import { AppleAmbientBackdrop } from './components/AppleAmbientBackdrop';
import { HomePage } from './components/HomePage';
import { FacultyLoginView } from './components/FacultyLoginView';
import { StudentPortal } from './components/StudentPortal';
import { googleSignIn, initAuth, logoutAdmin } from './services/firebaseAuth';
import { authApi, type AuthenticatedUser } from './services/api';
type AppRoute =
  | { type: 'home' }
  | { type: 'admin' }
  | { type: 'faculty' }
  | { type: 'student'; slug: string };

function parseLocationRoute(): AppRoute {
  const pathMatch = window.location.pathname.match(/^\/exam\/([^/?#]+)/);
  if (pathMatch && pathMatch[1]) {
    return { type: 'student', slug: decodeURIComponent(pathMatch[1]) };
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('exam');
  if (querySlug && querySlug.trim()) {
    return { type: 'student', slug: querySlug.trim() };
  }
  if (window.location.pathname.startsWith('/admin')) {
    return { type: 'admin' };
  }
  if (window.location.pathname.startsWith('/faculty')) {
    return { type: 'faculty' };
  }
  return { type: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const navigate = useCallback((nextRoute: AppRoute) => {
    let targetUrl = '/';
    if (nextRoute.type === 'admin') {
      targetUrl = '/admin';
    } else if (nextRoute.type === 'faculty') {
      targetUrl = '/faculty';
    } else if (nextRoute.type === 'student') {
      targetUrl = `/exam/${encodeURIComponent(nextRoute.slug)}`;
    }
    if (window.location.pathname + window.location.search !== targetUrl) {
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

  const unsubscribe = initAuth((firebaseUser, tokenAvailable) => {
    setUser(firebaseUser);
    setHasDriveToken(tokenAvailable);

    if (!firebaseUser) {
      setCurrentUser(null);
      setAuthReady(true);
      return;
    }

    setAuthReady(false);

    authApi.getCurrentUser()
      .then((authenticatedUser) => {
        setCurrentUser(authenticatedUser);
        setAuthError(null);
      })
      .catch((err) => {
        setCurrentUser(null);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to verify your account.'
        );
      })
      .finally(() => {
        setAuthReady(true);
      });
  });

  return () => unsubscribe();
}, [route.type]);


  const handleSignIn = async (): Promise<string | null> => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setHasDriveToken(true);
      const authenticatedUser = await authApi.getCurrentUser();
      setCurrentUser(authenticatedUser);
      return res.accessToken;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setAuthError(msg);
      return null;
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logoutAdmin();
    setUser(null);
    setCurrentUser(null);
    setHasDriveToken(false);
    navigate({ type: 'home' });
  };

  let content = null;

  if (route.type === 'student') {
    content = (
      <StudentPortal
        key={route.slug}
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
        onOpenExamSlug={(slug) => navigate({ type: 'student', slug })}
      />
    );
  } else if (!authReady) {
    content = (
      <div className="min-h-screen flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
        Initializing Talent-IQ...
      </div>
    );
  } else if (route.type === 'faculty' && !user) {
    content = (
      <FacultyLoginView
        onBackHome={() => navigate({ type: 'home' })}
      />
    );
  } else if (!user) {
    content = (
      <AdminLoginView
        onSignIn={async () => {
          await handleSignIn();
        }}
        onBackHome={() => navigate({ type: 'home' })}
        isLoading={isLoggingIn}
        error={authError}
      />
    );
  
} else if (!currentUser) {
  content = (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center">
      <h2 className="text-xl font-semibold">Access Denied</h2>
      <p className="text-sm text-[#6E6E73]">
        {authError || 'Your account is not authorized.'}
      </p>
      <button
        onClick={handleSignOut}
        className="rounded-lg bg-[#0071E3] px-5 py-2 text-white"
      >
        Sign Out
      </button>
    </div>
  );
} else if (currentUser.role === 'super_admin') {
  content = (
    <AdminDashboard
      user={user}
      hasDriveToken={hasDriveToken}
      onReconnectDrive={handleSignIn}
      onSignOut={handleSignOut}
      onGoHome={() => navigate({ type: 'home' })}
    />
  );
} else {
  content = (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center">
      <h2 className="text-xl font-semibold">Faculty Account Verified</h2>
      <p className="text-sm text-[#6E6E73]">
        Welcome, {currentUser.name}!
      </p>
      <p className="text-sm text-[#6E6E73]">
        Your faculty dashboard will be available soon.
      </p>
      <button
        onClick={handleSignOut}
        className="rounded-lg bg-[#0071E3] px-5 py-2 text-white"
      >
        Sign Out
      </button>
    </div>
  );
}


  return (
    <div className="relative isolate min-h-screen">
      <AppleAmbientBackdrop />
      <div className="relative z-10 min-h-screen">{content}</div>
    </div>
  );
}
