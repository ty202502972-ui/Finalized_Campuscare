import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import ladyJusticeCutout from './assets/lady-justice-cutout.png';
import CampusCareLanding from './CampusCareLanding.jsx';
import FirstLoginPasswordChange from './FirstLoginPasswordChange.jsx';
import PrivacyNotice from './PrivacyNotice.jsx';
import PortalSkeleton from './PortalSkeleton.jsx';

// Code-split the role-specific/heavy views so students don't download the
// admin queue (incl. analytics + PDF builder) or the superadmin console,
// and vice versa. Landing/login stay in the initial bundle.
const Register = lazy(() => import('./Register.jsx'));
const ForgotPassword = lazy(() => import('./ForgotPassword.jsx'));
const StudentVerification = lazy(() => import('./StudentVerification.jsx'));
const Dashboard = lazy(() => import('./Dashboard.jsx'));
const SubmitGrievance = lazy(() => import('./SubmitGrievance.jsx'));
const GrievanceQueue = lazy(() => import('./GrievanceQueue.jsx'));
const SuperadminConsole = lazy(() => import('./SuperadminConsole.jsx'));

const viewLoadingFallback = <PortalSkeleton label="Loading your CampusCare portal" />;
import { apiRequest } from './apiClient.js';
import useScrollReveal from './useScrollReveal.js';

const protectedViews = new Set([
  'dashboard',
  'admin',
  'superadmin',
  'submit-grievance',
  'verification',
  'change-password',
]);

const mapApiUser = (user) => ({
  universityEmail: user.email,
  fullName: user.full_name,
  studentId: user.id,
  college: user.department || '',
  department: user.department || '',
  role: user.role,
  emailVerified: Boolean(user.email_verified_at || user.emailVerified),
  corStatus: user.cor_status || user.corStatus || 'pending',
  corSubmitted: Boolean(user.corSubmitted || user.cor_submitted_at),
  corFileName: user.corFileName || user.cor_file_name || '',
  mustChangePassword: Boolean(user.mustChangePassword || user.must_change_password),
});

const getDefaultViewForUser = (user) => {
  if (user.role === 'superadmin') return 'superadmin';
  if (user.role === 'admin') return 'admin';
  return 'dashboard';
};

const getInitialView = () => {
  if (typeof window === 'undefined') {
    return 'login';
  }

  if (window.location.hash === '#register') {
    return 'register';
  }

  if (window.location.hash === '#forgot-password') {
    return 'forgot-password';
  }

  if (window.location.hash === '#submit-grievance') {
    return 'submit-grievance';
  }
  if (window.location.hash === '#verification') {
    return 'verification';
  }

  if (window.location.hash === '#change-password') {
    return 'change-password';
  }

  if (window.location.hash === '#admin') {
    return 'admin';
  }

  if (window.location.hash === '#superadmin') {
    return 'superadmin';
  }

  if (window.location.hash === '#dashboard') {
    return 'dashboard';
  }

  if (window.location.hash === '#login') {
    return 'login';
  }

  if (window.location.hash === '#privacy') {
    return 'privacy';
  }

  if (window.location.hash === '#landing') {
    return 'landing';
  }

  if (window.location.hash === '#submit' || window.location.hash === '#view') {
    return 'login';
  }

  return 'landing';
};

export default function App() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [notification, setNotification] = useState(null);
  const [authSession, setAuthSession] = useState(null);
  const [currentView, setCurrentView] = useState(getInitialView);
  const [landingTheme, setLandingTheme] = useState(() => {
    try {
      return window.localStorage.getItem('campuscare.landingTheme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [dashboardUser, setDashboardUser] = useState(null);
  const [dashboardTab, setDashboardTab] = useState('Dashboard');
  const [savedGrievanceState, setSavedGrievanceState] = useState({ grievances: [], error: '', loading: true });
  useScrollReveal(
    `${currentView}:${isAuthLoading ? 'loading' : 'ready'}`,
    !isAuthLoading && !['dashboard', 'admin', 'superadmin'].includes(currentView),
  );

  useEffect(() => {
    try {
      window.sessionStorage.removeItem('campuscare.session');
    } catch (error) {
      console.error('Unable to clear the previous browser session data:', error);
    }

    let active = true;
    apiRequest('/api/auth/session')
      .then((result) => {
        if (!active) return;
        const session = { user: mapApiUser(result.user) };
        setAuthSession(session);
        setDashboardUser(session.user);
      })
      .catch((error) => {
        if (active && error.status !== 401) {
          setNotification({
            type: 'error',
            message: error instanceof Error ? error.message : 'Unable to verify your login session.',
          });
        }
      })
      .finally(() => {
        if (active) setIsAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isAuthLoading) return undefined;

    const syncViewFromHash = () => {
      const requestedView = getInitialView();
      if (authSession?.user.mustChangePassword) {
        if (requestedView !== 'change-password') window.location.hash = '#change-password';
        setCurrentView('change-password');
        return;
      }
      if (requestedView === 'change-password' && authSession) {
        const destination = getDefaultViewForUser(authSession.user);
        window.location.hash = `#${destination}`;
        setCurrentView(destination);
        return;
      }
      if (protectedViews.has(requestedView) && !authSession) {
        window.location.hash = '#login';
        setCurrentView('login');
        return;
      }
      if (authSession?.user.role === 'superadmin' && !['superadmin', 'admin', 'privacy'].includes(requestedView)) {
        window.location.hash = '#superadmin';
        setCurrentView('superadmin');
        return;
      }
      if (requestedView === 'admin' && !['admin', 'superadmin'].includes(authSession?.user.role)) {
        const destination = getDefaultViewForUser(authSession.user);
        window.location.hash = `#${destination}`;
        setCurrentView(destination);
        return;
      }
      if (
        ['dashboard', 'submit-grievance', 'verification'].includes(requestedView)
        && authSession
        && authSession.user.role !== 'student'
      ) {
        const destination = getDefaultViewForUser(authSession.user);
        window.location.hash = `#${destination}`;
        setCurrentView(destination);
        return;
      }
      if (
        ['submit-grievance', 'verification'].includes(requestedView)
        && authSession?.user.role === 'student'
      ) {
        setDashboardTab(requestedView === 'submit-grievance' ? 'Submit Case' : 'Account Verification');
        window.location.hash = '#dashboard';
        setCurrentView('dashboard');
        return;
      }
      if (requestedView === 'superadmin' && authSession?.user.role !== 'superadmin') {
        const destination = getDefaultViewForUser(authSession.user);
        window.location.hash = `#${destination}`;
        setCurrentView(destination);
        return;
      }
      setCurrentView(requestedView);
    };

    syncViewFromHash();
    window.addEventListener('hashchange', syncViewFromHash);

    return () => window.removeEventListener('hashchange', syncViewFromHash);
  }, [authSession, isAuthLoading]);

  useEffect(() => {
    if (
      !authSession
      || authSession.user.mustChangePassword
    ) return undefined;

    let active = true;
    const refreshComplaints = async () => {
      if (document.hidden) return;
      try {
        const result = await apiRequest('/api/complaints');
        if (active) {
          setSavedGrievanceState({ grievances: result.complaints, error: '', loading: false });
        }
      } catch (error) {
        if (active) {
          setSavedGrievanceState((previousState) => ({
            ...previousState,
            error: error instanceof Error ? error.message : 'Unable to load complaints.',
            loading: false,
          }));
        }
      }
    };

    refreshComplaints();
    const intervalId = window.setInterval(refreshComplaints, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [authSession]);

  const handleGoToRegister = () => {
    setCurrentView('register');
    window.location.hash = '#register';
  };

  const handleGoToForgotPassword = () => {
    setNotification(null);
    setCurrentView('forgot-password');
    window.location.hash = '#forgot-password';
  };

  const handleGoToLogin = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      setNotification(null);
    } catch (error) {
      setNotification({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to end your session.',
      });
    } finally {
      setAuthSession(null);
      setDashboardUser(null);
      setDashboardTab('Dashboard');
      setSavedGrievanceState({ grievances: [], error: '', loading: true });
      setCurrentView('login');
      window.location.hash = '#login';
    }
  };

  const handleLandingLogin = () => {
    setCurrentView('login');
    window.location.hash = '#login';
  };

  const handleLandingThemeChange = (nextTheme) => {
    setLandingTheme(nextTheme);
    try {
      window.localStorage.setItem('campuscare.landingTheme', nextTheme);
    } catch {
      // Retain the in-memory theme if browser storage is unavailable.
    }
  };

  const handleGoToLanding = () => {
    setCurrentView('landing');
    window.location.hash = '#landing';
  };

  const handleVerificationStatusChange = useCallback((apiUser) => {
    const refreshedUser = mapApiUser(apiUser);
    setDashboardUser((currentUser) => {
      if (
        currentUser
        && currentUser.emailVerified === refreshedUser.emailVerified
        && currentUser.corStatus === refreshedUser.corStatus
        && currentUser.corSubmitted === refreshedUser.corSubmitted
        && currentUser.corFileName === refreshedUser.corFileName
      ) {
        return currentUser;
      }
      return refreshedUser;
    });
  }, []);

  const handleOpenMyGrievances = () => {
    setDashboardTab('My Grievances');
    setCurrentView('dashboard');
    window.location.hash = '#dashboard';
  };

  const handleSaveGrievance = async (formData) => {
    if (!authSession) {
      throw new Error('Please log in again before submitting a complaint.');
    }

    const result = await apiRequest('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(formData),
    });
    const savedGrievance = result.complaint;
    setSavedGrievanceState((previousState) => ({
      ...previousState,
      grievances: [
        savedGrievance,
        ...previousState.grievances.filter((grievance) => grievance.id !== savedGrievance.id),
      ],
      error: '',
    }));
    return savedGrievance;
  };

  const handleUpdateGrievance = async (grievanceId, formData) => {
    if (!authSession) {
      throw new Error('Please log in again before editing a complaint.');
    }

    const result = await apiRequest(
      `/api/complaints/${encodeURIComponent(grievanceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(formData),
      },
    );
    const updatedGrievance = result.complaint;
    setSavedGrievanceState((previousState) => ({
      ...previousState,
      grievances: previousState.grievances.map((grievance) => (
        grievance.id === updatedGrievance.id ? updatedGrievance : grievance
      )),
      error: '',
    }));
    return updatedGrievance;
  };

  const handleWithdrawGrievance = async (grievanceId) => {
    if (!authSession) {
      throw new Error('Please log in again before withdrawing a complaint.');
    }

    const result = await apiRequest(
      `/api/complaints/${encodeURIComponent(grievanceId)}`,
      { method: 'DELETE' },
    );
    const withdrawnGrievance = result.complaint;
    setSavedGrievanceState((previousState) => ({
      ...previousState,
      grievances: previousState.grievances.map((grievance) => (
        grievance.id === withdrawnGrievance.id ? withdrawnGrievance : grievance
      )),
      error: '',
    }));
    return withdrawnGrievance;
  };

  const handleComplaintStatusUpdate = (updatedComplaint) => {
    setSavedGrievanceState((previousState) => ({
      ...previousState,
      grievances: previousState.grievances.map((grievance) => (
        grievance.id === updatedComplaint.id ? updatedComplaint : grievance
      )),
      error: '',
    }));
  };

  const handleGrievanceSubmitted = () => {
    setDashboardTab('Dashboard');
    setCurrentView('dashboard');
    window.location.hash = '#dashboard';
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setIsLoading(true);
    setNotification(null);

    try {
      const result = await apiRequest('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });

      const user = result.user;
      const session = { user: mapApiUser(user) };
      setAuthSession(session);
      setDashboardUser(session.user);
      setSavedGrievanceState({ grievances: [], error: '', loading: true });
      const mappedUser = mapApiUser(user);
      setPassword('');
      const destination = mappedUser.mustChangePassword
        ? 'change-password'
        : getDefaultViewForUser(mappedUser);
      setDashboardUser(mappedUser);
      setCurrentView(destination);
      window.history.replaceState(
        window.history.state,
        '',
        `#${destination}`,
      );
    } catch (error) {
      setNotification({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to reach the login service.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFirstPasswordChange = async ({ currentPassword, newPassword }) => {
    await apiRequest('/api/auth/password/change', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const updatedUser = { ...authSession.user, mustChangePassword: false };
    setAuthSession({ user: updatedUser });
    setDashboardUser(updatedUser);
    const destination = getDefaultViewForUser(updatedUser);
    setCurrentView(destination);
    window.location.hash = `#${destination}`;
  };

  if (isAuthLoading && protectedViews.has(currentView)) {
    return (
      <PortalSkeleton label="Checking your secure CampusCare session" />
    );
  }

  if (currentView === 'change-password' && authSession) {
    return (
      <FirstLoginPasswordChange
        user={authSession.user}
        onSubmit={handleFirstPasswordChange}
        onLogout={handleGoToLogin}
      />
    );
  }

  if (currentView === 'superadmin' && authSession?.user.role === 'superadmin') {
    return (
      <Suspense fallback={viewLoadingFallback}>
        <SuperadminConsole
          user={dashboardUser}
          onLogout={handleGoToLogin}
        />
      </Suspense>
    );
  }

  const canViewAdminQueue = ['admin', 'superadmin'].includes(authSession?.user.role);
  if (currentView === 'admin' && canViewAdminQueue) {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
          <GrievanceQueue
            user={dashboardUser}
            onLogout={handleGoToLogin}
          />
        </Suspense>
      </div>
    );
  }

  if (currentView === 'privacy') {
    return (
      <div className="app-view-transition">
        <PrivacyNotice
          onBackToLogin={handleGoToLogin}
          onGoToLanding={handleGoToLanding}
        />
      </div>
    );
  }

  if (currentView === 'landing') {
    return (
      <div className="app-view-transition">
        <CampusCareLanding
          onLogin={handleLandingLogin}
          theme={landingTheme}
          onThemeChange={handleLandingThemeChange}
        />
      </div>
    );
  }

  if (currentView === 'register') {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
          <Register
            onBackToLogin={handleGoToLogin}
          />
        </Suspense>
      </div>
    );
  }

  if (currentView === 'forgot-password') {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
          <ForgotPassword onBackToLogin={handleGoToLogin} />
        </Suspense>
      </div>
    );
  }

  if (currentView === 'verification') {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
        <StudentVerification
          user={dashboardUser}
          onStatusChange={handleVerificationStatusChange}
          onComplete={async () => {
            try {
              const result = await apiRequest('/api/auth/session');
              const refreshedUser = mapApiUser(result.user);
              setDashboardUser(refreshedUser);
              setAuthSession({ user: refreshedUser });
              if (refreshedUser.emailVerified && refreshedUser.corStatus === 'approved') {
                setCurrentView('dashboard');
                window.location.hash = '#dashboard';
              }
            } catch {
              setNotification({
                type: 'error',
                message: 'Unable to refresh verification status. Please log in again.',
              });
            }
          }}
          onBack={handleGoToLogin}
        />
        </Suspense>
      </div>
    );
  }

  if (
    currentView === 'dashboard'
    || (currentView === 'admin' && authSession?.user.role === 'student')
  ) {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
        <Dashboard
          user={dashboardUser}
          grievances={savedGrievanceState.grievances}
          grievanceError={savedGrievanceState.error}
          grievancesLoading={savedGrievanceState.loading}
          onSubmitGrievance={handleSaveGrievance}
          onVerificationStatusChange={handleVerificationStatusChange}
          onUpdateGrievance={handleUpdateGrievance}
          onWithdrawGrievance={handleWithdrawGrievance}
          onComplaintStatusUpdate={handleComplaintStatusUpdate}
          onLogout={handleGoToLogin}
          initialTab={dashboardTab}
        />
        </Suspense>
      </div>
    );
  }

  if (currentView === 'submit-grievance') {
    return (
      <div className="app-view-transition">
        <Suspense fallback={viewLoadingFallback}>
          <SubmitGrievance
            user={dashboardUser}
            onCancel={handleGrievanceSubmitted}
            onSubmit={handleSaveGrievance}
            onViewTickets={handleOpenMyGrievances}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div data-theme={landingTheme} className="app-view-transition login-page min-h-screen w-full bg-[#f3f4f6] flex items-center justify-center p-4 md:p-8 antialiased">
      <div className="w-full max-w-[1080px] bg-white rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[640px] border border-gray-100" data-scroll-reveal>
        <a
          href="#landing"
          onClick={handleGoToLanding}
          aria-label="Return to CampusCare home"
          className="login-hero-panel md:col-span-5 relative flex flex-col justify-end p-8 md:p-12 text-white overflow-hidden min-h-[340px] md:min-h-full cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-[-8px] focus-visible:outline-white"
        >
          <img
            src={ladyJusticeCutout}
            alt=""
            aria-hidden="true"
            className="login-hero-statue absolute inset-0 h-full w-full object-contain object-center transition-transform duration-700 hover:scale-105"
          />

          <div className="login-hero-overlay absolute inset-0" />

          <div className="relative z-10 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              Welcome Home,
              <br />
              <span className="login-hero-accent">Crimsons.</span>
            </h1>

            <p className="text-gray-200 text-xs sm:text-sm leading-relaxed max-w-md font-normal opacity-90">
              Step back into the heart of the Crimson Frontier. Access your official campus grievance and student support portal, and stay connected with the WMSU community.
            </p>
          </div>
        </a>

        <div className="md:col-span-7 p-6 sm:p-10 md:p-12 flex flex-col justify-between bg-white">
          <div className="max-w-md mx-auto w-full space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Welcome to CampusCare
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 leading-snug">
                Sign in to track your grievances, submit new concerns, and access ombudsman support.
              </p>
            </div>

            {notification && (
              <div
                role="status"
                aria-live="polite"
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                  notification.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>{notification.message}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4 pt-1">
              <div className="space-y-1">
                <label htmlFor="campus-identifier" className="text-[10px] font-bold tracking-wider text-gray-500 uppercase">
                  ACCOUNT ID OR WMSU EMAIL
                </label>
                <div className="relative">
                  <input
                    id="campus-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="Student ID or WMSU email"
                    className="w-full cursor-text caret-[#c50337] px-3.5 py-2.5 sm:py-3 bg-white text-slate-900 font-semibold text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#c50337]/20 focus:border-[#c50337] transition-[border-color,box-shadow,background-color] placeholder:text-gray-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label htmlFor="campus-password" className="text-[10px] font-bold tracking-wider text-gray-500 uppercase">
                    PASSWORD
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-controls="campus-password"
                    aria-pressed={showPassword}
                    className="text-xs text-slate-500 hover:text-slate-800 font-medium flex items-center gap-1.5 transition-colors focus:outline-none"
                  >
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5 text-gray-500" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-gray-500" />
                    )}
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="campus-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••••••"
                    className="w-full cursor-text caret-[#c50337] px-3.5 py-2.5 sm:py-3 bg-white text-slate-900 font-semibold text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#c50337]/20 focus:border-[#c50337] transition-[border-color,box-shadow,background-color] placeholder:text-gray-400"
                  />
                </div>
                <div className="text-right">
                  <button
                    type="button"
                    onClick={handleGoToForgotPassword}
                    className="text-xs font-semibold text-[#c50337] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c50337]"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 bg-[#c50337] hover:bg-[#02060e] text-white font-semibold rounded-xl text-sm shadow-md hover:shadow-lg active:scale-[0.99] transition-[transform,color,background-color,box-shadow] duration-150 flex items-center justify-center gap-2 disabled:opacity-70 mt-2"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Log in</span>
                )}
              </button>
            </form>

            <p className="text-center text-xs text-gray-500 font-normal pt-1">
              Don't have an active tracking ID?{' '}
              <button type="button" onClick={handleGoToRegister} className="font-semibold text-[#c50337] hover:underline">
                Register account
              </button>
            </p>
          </div>

          <div className="pt-6 mt-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between text-[11px] text-gray-400 gap-2">
            <span>© Western Mindanao State University</span>
            <a href="#privacy" className="hover:text-gray-600 transition-colors">
              Data Privacy (RA 10173)
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
