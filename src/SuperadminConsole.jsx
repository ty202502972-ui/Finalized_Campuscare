import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from './apiClient.js';
import campusCareLogo from './assets/campuscare-logo-transparent.png';
import LogoutConfirmation from './LogoutConfirmation.jsx';
import PortalSkeleton from './PortalSkeleton.jsx';

const emptyForm = { id: '', fullName: '', email: '' };
const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Admin Accounts', icon: Users },
  { label: 'Student Access', icon: GraduationCap },
  { label: 'Portal Settings', icon: Settings },
  { label: 'Audit Log', icon: History },
];

const auditActionLabels = {
  admin_account_created: 'created an admin account',
  admin_account_deactivated: 'deactivated an admin account',
  admin_account_reactivated: 'reactivated an admin account',
  admin_account_password_reset: 'reset the password for an admin account',
  student_account_password_reset: 'reset the password for a student account',
  admin_account_promoted: 'promoted an admin account to superadmin',
  superadmin_account_demoted: 'demoted a superadmin account to admin',
  superadmin_account_bootstrapped: 'bootstrapped the superadmin account',
  portal_settings_updated: 'updated portal settings',
};

export default function SuperadminConsole({ user, onLogout }) {
  const [activeNav, setActiveNav] = useState('Overview');
  const mainContentRef = useRef(null);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [studentAccounts, setStudentAccounts] = useState([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [searchedStudentQuery, setSearchedStudentQuery] = useState('');
  const [events, setEvents] = useState([]);
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState({
    intakeOpen: false,
    slaHours: 48,
    urgentSlaHours: 12,
  });
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [statusSaving, setStatusSaving] = useState({});
  const [passwordResetting, setPasswordResetting] = useState({});
  const [temporaryCredential, setTemporaryCredential] = useState(null);
  const [studentSearching, setStudentSearching] = useState(false);
  const [studentSearchError, setStudentSearchError] = useState('');

  const fetchData = useCallback(async () => {
    const [accountResult, auditResult, overviewResult, settingsResult] = await Promise.all([
      apiRequest('/api/auth/accounts'),
      apiRequest('/api/auth/accounts/audit'),
      apiRequest('/api/auth/superadmin/overview'),
      apiRequest('/api/settings'),
    ]);
    return {
      accounts: accountResult.accounts,
      events: auditResult.events,
      overview: overviewResult.overview,
      settings: settingsResult.settings,
    };
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await fetchData();
      setAccounts(data.accounts);
      setEvents(data.events);
      setOverview(data.overview);
      setSettings(data.settings);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load superadmin data.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchData, setSettings]);

  useEffect(() => {
    let active = true;
    fetchData()
      .then((data) => {
        if (!active) return;
        setAccounts(data.accounts);
        setEvents(data.events);
        setOverview(data.overview);
        setSettings(data.settings);
      })
      .catch((error) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Unable to load superadmin data.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchData]);

  const handleCreateAccount = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    setTemporaryCredential(null);
    try {
      const result = await apiRequest('/api/auth/accounts', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setAccounts((current) => [...current, result.account]
        .sort((left, right) => left.full_name.localeCompare(right.full_name)));
      setTemporaryCredential({
        accountId: result.account.id,
        fullName: result.account.full_name,
        password: result.temporaryPassword,
        accountType: 'admin',
      });
      setForm(emptyForm);
      await loadData();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to create the admin account.');
    } finally {
      setSaving(false);
    }
  };

  const handleAccountStatus = async (account) => {
    const nextIsActive = !account.is_active;
    if (account.is_active && !window.confirm(`Deactivate ${account.full_name}'s admin account?`)) return;

    setStatusSaving((current) => ({ ...current, [account.id]: true }));
    setSaveError('');
    try {
      const result = await apiRequest(`/api/auth/accounts/${encodeURIComponent(account.id)}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextIsActive }),
      });
      setAccounts((current) => current.map((item) => (
        item.id === result.account.id ? result.account : item
      )));
      await loadData();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to update the admin account.');
    } finally {
      setStatusSaving((current) => ({ ...current, [account.id]: false }));
    }
  };

  const handleAccountRole = async (account) => {
    const role = account.role === 'admin' ? 'superadmin' : 'admin';
    const action = role === 'superadmin' ? 'Promote' : 'Demote';
    if (!window.confirm(`${action} ${account.full_name} ${role === 'superadmin' ? 'to superadmin' : 'to admin'}? Their active sessions will end.`)) return;
    setStatusSaving((current) => ({ ...current, [account.id]: true }));
    setSaveError('');
    try {
      await apiRequest(`/api/auth/accounts/${encodeURIComponent(account.id)}/role`, {
        method: 'PATCH', body: JSON.stringify({ role }),
      });
      await loadData();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to update the account role.');
    } finally {
      setStatusSaving((current) => ({ ...current, [account.id]: false }));
    }
  };

  const handleResetPassword = async (account) => {
    if (!window.confirm(
      `Reset ${account.full_name}'s password? This will end their active sessions and require a password change at next sign-in.`,
    )) return;

    setPasswordResetting((current) => ({ ...current, [account.id]: true }));
    setSaveError('');
    setTemporaryCredential(null);
    try {
      const result = await apiRequest(
        `/api/auth/accounts/${encodeURIComponent(account.id)}/reset-password`,
        { method: 'POST' },
      );
      setTemporaryCredential({
        accountId: account.id,
        fullName: account.full_name,
        password: result.temporaryPassword,
        accountType: 'admin',
      });
      await loadData();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to reset the admin password.');
    } finally {
      setPasswordResetting((current) => ({ ...current, [account.id]: false }));
    }
  };

  const handleStudentSearch = async (event) => {
    event.preventDefault();
    const query = studentQuery.trim();
    setStudentSearchError('');
    setStudentAccounts([]);
    setTemporaryCredential(null);
    if (query.length < 2 || query.length > 100) {
      setSearchedStudentQuery('');
      setStudentSearchError('Search with 2 to 100 characters.');
      return;
    }

    setSearchedStudentQuery(query);
    setStudentSearching(true);
    try {
      const result = await apiRequest(`/api/auth/students?search=${encodeURIComponent(query)}`);
      setStudentAccounts(result.students);
    } catch (error) {
      setStudentSearchError(error instanceof Error ? error.message : 'Unable to search student accounts.');
    } finally {
      setStudentSearching(false);
    }
  };

  const handleResetStudentPassword = async (student) => {
    if (!window.confirm(
      `Reset ${student.full_name}'s password? This will end their active sessions and require a password change at next sign-in.`,
    )) return;

    setPasswordResetting((current) => ({ ...current, [student.id]: true }));
    setStudentSearchError('');
    setTemporaryCredential(null);
    try {
      const result = await apiRequest(
        `/api/auth/students/${encodeURIComponent(student.id)}/reset-password`,
        { method: 'POST' },
      );
      setTemporaryCredential({
        accountId: student.id,
        fullName: student.full_name,
        password: result.temporaryPassword,
        accountType: 'student',
      });
      await loadData();
    } catch (error) {
      setStudentSearchError(error instanceof Error ? error.message : 'Unable to reset the student password.');
    } finally {
      setPasswordResetting((current) => ({ ...current, [student.id]: false }));
    }
  };

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    setSettingsSaving(true);
    setSettingsError('');
    try {
      const result = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          intakeOpen: settings.intakeOpen,
          slaHours: Number(settings.slaHours),
          urgentSlaHours: Number(settings.urgentSlaHours),
        }),
      });
      setSettings(result.settings);
      await loadData();
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Unable to save portal settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleNavigation = (label) => {
    setActiveNav(label);
    setMenuOpen(false);
    mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showSidebarLabels = sidebarExpanded || menuOpen;

  return (
    <div className="superadmin-dashboard app-viewport-shell flex bg-slate-100 p-2 text-slate-700 sm:p-4">
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl">
        {menuOpen && (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-slate-950/25 md:hidden"
            aria-label="Close superadmin navigation"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <aside
          className={`z-40 m-3 mr-0 w-64 shrink-0 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm transition-[width,padding] duration-200 ease-in-out ${
            sidebarExpanded ? 'md:w-64 md:p-5' : 'md:w-[4.75rem] md:p-3'
          } md:m-4 md:mr-0 md:flex md:flex-col md:justify-between ${
            menuOpen ? 'fixed inset-y-3 left-3 flex flex-col justify-between md:static' : 'hidden'
          }`}
        >
          <div>
            <div className={`mb-7 flex items-center gap-3 ${showSidebarLabels ? 'justify-between' : 'flex-col-reverse'}`}>
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full object-contain" />
                </div>
                <div className={showSidebarLabels ? 'min-w-0' : 'hidden'}>
                  <h1 className="truncate text-sm font-bold leading-tight tracking-tight text-slate-900">CampusCare</h1>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Superadmin Portal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarExpanded((isExpanded) => !isExpanded)}
                aria-label={sidebarExpanded ? 'Collapse superadmin sidebar' : 'Expand superadmin sidebar'}
                aria-expanded={sidebarExpanded}
                aria-controls="superadmin-navigation"
                title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
                className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 md:grid"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav id="superadmin-navigation" aria-label="Superadmin navigation" className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.label;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNavigation(item.label)}
                    aria-current={isActive ? 'page' : undefined}
                    title={showSidebarLabels ? undefined : item.label}
                    className={`flex w-full items-center rounded-xl py-2.5 text-left text-xs font-semibold transition-colors ${
                      showSidebarLabels ? 'justify-start gap-3 px-3.5' : 'justify-center px-0'
                    } ${
                      isActive
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-slate-900' : 'text-slate-500'}`} aria-hidden="true" />
                    <span className={showSidebarLabels ? '' : 'sr-only'}>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setLogoutConfirmationOpen(true)}
              title={showSidebarLabels ? undefined : 'Log out'}
              className={`flex w-full items-center rounded-xl py-2.5 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 ${
                showSidebarLabels ? 'justify-start gap-2.5 px-3' : 'justify-center px-0'
              }`}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className={showSidebarLabels ? '' : 'sr-only'}>Log out</span>
            </button>
          </div>
        </aside>

        <main ref={mainContentRef} className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <header className="sticky top-0 z-20 flex flex-col gap-3 bg-slate-50/95 px-4 py-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex min-h-14 items-center justify-between gap-3 rounded-full border border-slate-200/80 bg-white/95 px-4 py-2.5 shadow-sm sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 md:hidden"
                  aria-label={menuOpen ? 'Close superadmin navigation' : 'Open superadmin navigation'}
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((isOpen) => !isOpen)}
                >
                  {menuOpen
                    ? <X className="h-4 w-4" aria-hidden="true" />
                    : <Menu className="h-4 w-4" aria-hidden="true" />}
                </button>
                <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-white">
                  <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full object-contain" />
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-bold tracking-tight text-slate-900">CampusCare</span>
                  <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600 sm:inline">SUPERADMIN</span>
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => { window.location.hash = '#admin'; }}
                  className="rounded-lg border border-[#c50337] bg-[#c50337] px-3 py-2 text-xs font-semibold text-white hover:bg-[#02060e]"
                >
                  Admin casework
                </button>
                <span className="hidden max-w-48 truncate text-xs font-medium text-slate-600 sm:inline">
                  {user.fullName || user.universityEmail}
                </span>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-300 bg-slate-100 text-xs font-bold text-slate-700" aria-hidden="true">
                  {(user.fullName || user.universityEmail || 'S').slice(0, 1).toUpperCase()}
                </span>
              </div>
            </div>
            <div className="flex min-h-8 items-center justify-between gap-3 px-1">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{activeNav}</h2>
                <p className="text-xs text-slate-500">Platform administration</p>
              </div>
              <button
                type="button"
                onClick={() => setLogoutConfirmationOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:hidden"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Log out
              </button>
            </div>
          </header>

          <div className="space-y-8 p-5 sm:p-8">
          <section
            id="superadmin-overview-section"
            aria-labelledby="superadmin-overview-title"
            className={`space-y-4 ${activeNav === 'Overview' ? '' : 'hidden'}`}
          >
            <div>
              <h2 id="superadmin-overview-title" className="text-lg font-semibold text-slate-900">Institution overview</h2>
              <p className="mt-1 text-sm text-slate-600">Aggregate counts only; individual complaint records remain with admins.</p>
            </div>
            {isLoading ? (
              <PortalSkeleton variant="cards" label="Loading institution overview" />
            ) : loadError ? (
              <p role="alert" className="text-sm font-medium text-rose-800">{loadError}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Total complaints', overview.totalComplaints],
                  ['Open cases', overview.openCases],
                  ['Resolved / closed', overview.resolvedCases],
                  ['Active admins', overview.activeAdmins],
                ].map(([label, value]) => (
                  <article key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section
            id="superadmin-settings-section"
            aria-labelledby="superadmin-settings-title"
            className={`space-y-4 ${activeNav === 'Portal Settings' ? '' : 'hidden'}`}
          >
            <div>
              <h2 id="superadmin-settings-title" className="text-lg font-semibold text-slate-900">Portal settings</h2>
              <p className="mt-1 text-sm text-slate-600">Control grievance intake and response time targets.</p>
            </div>
            {isLoading && <PortalSkeleton variant="cards" label="Loading portal settings" />}
            {loadError && (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm font-medium text-rose-800">{loadError}</p>
                <button type="button" onClick={loadData} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
                  Retry
                </button>
              </div>
            )}
            <form onSubmit={handleSaveSettings} className={`grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-4 ${isLoading ? 'hidden' : ''}`}>
              <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={settings.intakeOpen}
                  onChange={(event) => setSettings({ ...settings, intakeOpen: event.target.checked })}
                  disabled={isLoading || settingsSaving || Boolean(loadError)}
                />
                Accept new complaints
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                Standard SLA hours
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={settings.slaHours}
                  onChange={(event) => setSettings({ ...settings, slaHours: event.target.value })}
                  disabled={isLoading || settingsSaving || Boolean(loadError)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  required
                />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                Urgent SLA hours
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={settings.urgentSlaHours}
                  onChange={(event) => setSettings({ ...settings, urgentSlaHours: event.target.value })}
                  disabled={isLoading || settingsSaving || Boolean(loadError)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  required
                />
              </label>
              <div className="flex flex-col justify-end gap-2">
                {settingsError && <p role="alert" className="text-sm font-medium text-rose-800">{settingsError}</p>}
                <button
                  type="submit"
                  disabled={isLoading || settingsSaving || Boolean(loadError)}
                  className="rounded-lg bg-[#c50337] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#02060e] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {settingsSaving ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </form>
          </section>

          <section
            id="superadmin-accounts-section"
            aria-labelledby="superadmin-accounts-title"
            className={`space-y-8 ${activeNav === 'Admin Accounts' ? '' : 'hidden'}`}
          >
            <header className="space-y-2 border-b border-slate-200 pb-5">
              <h2 id="superadmin-accounts-title" className="text-lg font-semibold text-slate-900">Administrator access</h2>
              <p className="max-w-3xl text-sm leading-6 text-slate-600">
                  Create and manage admin and superadmin access. New or reset passwords are temporary and must be changed at next sign-in. Multiple superadmins are supported.
              </p>
            </header>
            <section className="space-y-4">
              <h3 className="text-base font-semibold text-slate-900">Create an admin account</h3>
              <form onSubmit={handleCreateAccount} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-1.5 text-sm font-medium text-slate-700">
                    Account ID
                    <input
                      value={form.id}
                      onChange={(event) => setForm({ ...form, id: event.target.value })}
                      maxLength={20}
                      autoComplete="off"
                      pattern="[A-Za-z0-9\-]{1,20}"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                      required
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-slate-700">
                    Full name
                    <input
                      value={form.fullName}
                      onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                      maxLength={100}
                      autoComplete="name"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                      required
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-slate-700">
                    WMSU email
                    <input
                      type="email"
                      value={form.email}
                      onChange={(event) => setForm({ ...form, email: event.target.value })}
                      maxLength={100}
                      autoComplete="email"
                      pattern=".+@wmsu\.edu\.ph"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                      required
                    />
                  </label>
                </div>
                {saveError && <p role="alert" className="text-sm font-medium text-rose-800">{saveError}</p>}
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Creating account…' : 'Create admin account'}
                </button>
              </form>
            </section>
          </section>

          {temporaryCredential
            && temporaryCredential.accountType === (activeNav === 'Student Access' ? 'student' : 'admin')
            && ['Admin Accounts', 'Student Access'].includes(activeNav) && (
            <aside className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4" aria-labelledby="superadmin-temp-password-title">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="superadmin-temp-password-title" className="text-sm font-semibold text-slate-900">
                    One-time password for {temporaryCredential.fullName} ({temporaryCredential.accountId})
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    This password is shown only here. Share it through a secure channel; the {temporaryCredential.accountType} must change it at next sign-in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTemporaryCredential(null)}
                  className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Dismiss
                </button>
              </div>
              <code className="block select-all rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900">
                {temporaryCredential.password}
              </code>
            </aside>
          )}

          {['Admin Accounts', 'Student Access', 'Audit Log'].includes(activeNav) && (isLoading ? (
            <PortalSkeleton variant="table" label="Loading superadmin records" />
          ) : loadError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm font-medium text-rose-800">{loadError}</p>
              <button type="button" onClick={loadData} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
                Retry
              </button>
            </div>
          ) : (
            <>
              {activeNav === 'Admin Accounts' && (
                <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">Platform accounts</h3>
                    <p className="mt-1 text-sm text-slate-600">Deactivation revokes active sessions and blocks future sign-ins.</p>
                  </div>
                  <button type="button" onClick={loadData} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
                    Refresh
                  </button>
                </div>
                {accounts.length === 0 ? (
                  <p className="py-6 text-sm text-slate-600">No platform accounts have been created yet.</p>
                ) : (
                  <div className="overflow-x-auto border-y border-slate-200">
                    <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
                          <th scope="col" className="px-3 py-3 font-semibold">Account</th>
                          <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                          <th scope="col" className="px-3 py-3 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {accounts.map((account) => (
                          <tr key={account.id} className="border-b border-slate-100 last:border-0">
                            <td className="px-3 py-4">
                              <span className="block font-semibold text-slate-900">{account.full_name}</span>
                              <span className="mt-1 block text-xs text-slate-600">{account.id} · {account.email}</span>
                            </td>
                            <td className="px-3 py-4">
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                                {account.role === 'superadmin' ? 'Superadmin' : 'Admin'} · {account.is_active ? 'Active' : 'Deactivated'}
                              </span>
                            </td>
                            <td className="px-3 py-4 text-right">
                              <div className="flex justify-end gap-2">
                                {account.role === 'admin' && <button
                                  type="button"
                                  onClick={() => handleResetPassword(account)}
                                  disabled={Boolean(passwordResetting[account.id]) || Boolean(statusSaving[account.id])}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {passwordResetting[account.id] ? 'Resetting…' : 'Reset password'}
                                </button>}
                                <button
                                  type="button"
                                  onClick={() => handleAccountRole(account)}
                                  disabled={Boolean(statusSaving[account.id]) || Boolean(passwordResetting[account.id])}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {statusSaving[account.id] ? 'Updating…' : account.role === 'admin' ? 'Promote' : 'Demote'}
                                </button>
                                {account.role === 'admin' && <button
                                  type="button"
                                  onClick={() => handleAccountStatus(account)}
                                  disabled={Boolean(statusSaving[account.id]) || Boolean(passwordResetting[account.id])}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {statusSaving[account.id]
                                    ? 'Updating…'
                                    : account.is_active ? 'Deactivate' : 'Reactivate'}
                                </button>}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </section>
              )}

              {activeNav === 'Student Access' && (
                <section id="superadmin-student-access-section" className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">Student password recovery</h3>
                    <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                      Search by student ID, name, or WMSU email. Resetting a password signs the student out of all devices and requires a new password at their next sign-in.
                    </p>
                  </div>
                  <form onSubmit={handleStudentSearch} className="flex flex-col gap-3 sm:flex-row">
                    <label className="sr-only" htmlFor="superadmin-student-search">Student ID, name, or WMSU email</label>
                    <input
                      id="superadmin-student-search"
                      type="search"
                      value={studentQuery}
                      onChange={(event) => setStudentQuery(event.target.value)}
                      maxLength={100}
                      autoComplete="off"
                      placeholder="Student ID, name, or WMSU email"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={studentSearching || isLoading}
                      className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {studentSearching ? 'Searching…' : 'Search students'}
                    </button>
                  </form>
                  {studentSearchError && <p role="alert" className="text-sm font-medium text-rose-800">{studentSearchError}</p>}
                  {studentSearching && <p role="status" className="text-sm text-slate-600">Searching student accounts…</p>}
                  {!studentSearching && searchedStudentQuery && studentAccounts.length === 0 && !studentSearchError && (
                    <p className="py-4 text-sm text-slate-600">No students matched “{searchedStudentQuery}”.</p>
                  )}
                  {studentAccounts.length > 0 && (
                    <>
                      <p className="text-xs text-slate-500">Showing up to 25 matches. Narrow your search if the student is not listed.</p>
                      <div className="overflow-x-auto border-y border-slate-200">
                        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
                              <th scope="col" className="px-3 py-3 font-semibold">Student</th>
                              <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                              <th scope="col" className="px-3 py-3 text-right font-semibold">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {studentAccounts.map((student) => (
                              <tr key={student.id} className="border-b border-slate-100 last:border-0">
                                <td className="px-3 py-4">
                                  <span className="block font-semibold text-slate-900">{student.full_name}</span>
                                  <span className="mt-1 block text-xs text-slate-600">{student.id} · {student.email}</span>
                                </td>
                                <td className="px-3 py-4">
                                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                                    {student.is_active ? 'Active' : 'Deactivated'}
                                  </span>
                                </td>
                                <td className="px-3 py-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleResetStudentPassword(student)}
                                    disabled={!student.is_active || Boolean(passwordResetting[student.id])}
                                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    {passwordResetting[student.id] ? 'Resetting…' : 'Issue one-time password'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              )}

              {activeNav === 'Audit Log' && (
                <section id="superadmin-audit-section" className="space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Audit log</h3>
                  <p className="mt-1 text-sm text-slate-600">Recent account, student access, and portal-settings changes.</p>
                </div>
                {events.length === 0 ? (
                  <p className="py-4 text-sm text-slate-600">No platform changes have been recorded.</p>
                ) : (
                  <ol className="divide-y divide-slate-200 border-y border-slate-200">
                    {events.map((event) => (
                      <li key={event.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                        <span className="text-slate-800">
                          <strong>{event.actor_name || event.actor_user_id || 'System'}</strong>
                          {' '}{auditActionLabels[event.action] || event.action}
                          {['admin_account', 'superadmin_account', 'student_account'].includes(event.target_type) && (
                            <> <strong>{event.target_name || event.target_id || 'deleted account'}</strong></>
                          )}
                        </span>
                        <time className="text-xs text-slate-500" dateTime={event.created_at}>
                          {new Date(event.created_at).toLocaleString()}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}
                </section>
              )}
            </>
          ))}
          </div>
        </main>
      </div>
      {logoutConfirmationOpen && (
        <LogoutConfirmation
          onCancel={() => setLogoutConfirmationOpen(false)}
          onConfirm={onLogout}
        />
      )}
    </div>
  );
}
