/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, Suspense } from 'react';
import { Locale, User, UserRole, translations } from '@kore-base/shared';
import { AuthSplitScreen } from './components/AuthSplitScreen';
import { apiFetch } from './api';
import {
  LayoutDashboard,
  Building2,
  Users,
  SlidersHorizontal,
  UserCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

const DashboardView = React.lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const WorkspaceView = React.lazy(() =>
  import('./components/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const UsersManagementView = React.lazy(() =>
  import('./components/UsersManagementView').then((m) => ({ default: m.UsersManagementView }))
);
const SettingsView = React.lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const ProfileView = React.lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);

type ActiveTab = 'dashboard' | 'workspace' | 'users' | 'settings' | 'profile';

const PUBLIC_TITLES: Record<Locale, string> = {
  'pt-BR': 'Kore Base — Plataforma Full-Stack Corporativa com RBAC e Multi-LLM',
  es: 'Kore Base — Plataforma Full-Stack Empresarial con RBAC y Multi-LLM',
  en: 'Kore Base — Enterprise Full-Stack Foundation with RBAC & Multi-LLM',
};

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'pt-BR';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/es') return 'es';
  if (path === '/en') return 'en';
  const langParam = new URLSearchParams(window.location.search).get('lang');
  if (langParam === 'es' || langParam === 'en' || langParam === 'pt-BR') return langParam;
  return 'pt-BR';
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [requireAdminMfaSetup, setRequireAdminMfaSetup] = useState(false);

  const t = translations[locale];
  const isAuthenticated = Boolean(token && user);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = isAuthenticated
      ? `${t.nav[activeTab]} · ${t.brand.name}`
      : PUBLIC_TITLES[locale];

    let robotsTag = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robotsTag) {
      robotsTag = document.createElement('meta');
      robotsTag.name = 'robots';
      document.head.appendChild(robotsTag);
    }
    robotsTag.content = 'noindex, nofollow, noarchive';
  }, [locale, isAuthenticated, activeTab, t]);

  const handlePublicLocaleChange = (nextLocale: Locale) => {
    setLocale(nextLocale);
    if (typeof window !== 'undefined' && !isAuthenticated) {
      const targetPath = nextLocale === 'pt-BR' ? '/' : `/${nextLocale}`;
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  };

  const handleAuthSuccess = (
    newToken: string,
    loggedUser: User,
    mfaPolicyRequired = false
  ) => {
    setToken(newToken);
    setUser(loggedUser);
    setRequireAdminMfaSetup(mfaPolicyRequired);
    if (loggedUser.locale) {
      setLocale(loggedUser.locale);
    }
    setActiveTab(mfaPolicyRequired ? 'profile' : 'dashboard');
    setMobileMenuOpen(false);
  };

  const handleSignOut = () => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setActiveTab('dashboard');
    setMobileMenuOpen(false);
    if (activeToken) {
      void apiFetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => undefined);
    }
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  if (!token || !user) {
    return (
      <AuthSplitScreen
        locale={locale}
        onLocaleChange={handlePublicLocaleChange}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const isAdmin = user.role === UserRole.ADMIN;
  const effectiveTab: ActiveTab =
    !isAdmin && (activeTab === 'users' || activeTab === 'settings') ? 'dashboard' : activeTab;

  const renderNavigationLinks = () => (
    <>
      <button
        type="button"
        onClick={() => handleSelectTab('dashboard')}
        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          effectiveTab === 'dashboard'
            ? 'bg-slate-900 text-white'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
        }`}
      >
        <LayoutDashboard className="w-4 h-4 shrink-0" />
        <span>{t.nav.dashboard}</span>
      </button>

      <button
        type="button"
        onClick={() => handleSelectTab('workspace')}
        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          effectiveTab === 'workspace'
            ? 'bg-slate-900 text-white'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
        }`}
      >
        <Building2 className="w-4 h-4 shrink-0" />
        <span>{t.nav.workspace}</span>
      </button>

      {isAdmin && (
        <>
          <button
            type="button"
            onClick={() => handleSelectTab('users')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveTab === 'users'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>{t.nav.users}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('settings')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveTab === 'settings'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>{t.nav.settings}</span>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={() => handleSelectTab('profile')}
        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          effectiveTab === 'profile'
            ? 'bg-slate-900 text-white'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
        }`}
      >
        <UserCircle className="w-4 h-4 shrink-0" />
        <span>{t.nav.profile}</span>
      </button>
    </>
  );

  const renderSidebarFooter = () => (
    <div className="shrink-0 p-4 border-t border-slate-200 bg-white space-y-3">
      <div className="text-xs">
        <div className="font-semibold text-slate-900 truncate">{user.name}</div>
        <div className="font-mono text-[11px] text-slate-500 truncate">{user.email}</div>
        <div className="mt-1 text-[11px] text-slate-500 truncate">
          {isAdmin ? t.nav.roleAdmin : t.nav.roleClient} · {user.department}
        </div>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        className="w-full px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
      >
        <LogOut className="w-3.5 h-3.5 shrink-0" />
        <span>{t.nav.signOut}</span>
      </button>
    </div>
  );

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-slate-50 text-slate-900">
      {/* DESKTOP FIXED FULL-HEIGHT SIDEBAR (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:justify-between lg:w-60 lg:h-dvh bg-white border-r border-slate-200 shrink-0">
        {/* Top Brand Header */}
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 bg-slate-900 rounded flex items-center justify-center text-white font-mono text-[11px] font-semibold">
              KB
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {t.brand.name}
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {t.brand.version}
          </span>
        </div>

        {/* Scrollable Middle Navigation */}
        <nav
          className="flex-1 overflow-y-auto p-3 flex flex-col gap-1"
          aria-label="Main navigation"
        >
          {renderNavigationLinks()}
        </nav>

        {/* Pinned Bottom User Profile & Sign Out Footer */}
        {renderSidebarFooter()}
      </aside>

      {/* MOBILE SLIDE-OVER SIDEBAR & BACKDROP OVERLAY */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] transition-opacity"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Lateral Sidebar Panel (100% Screen Height, Fixed Bottom Profile/Logout) */}
          <aside
            className="relative z-10 w-64 max-w-[80vw] h-dvh bg-white border-r border-slate-200 flex flex-col justify-between shadow-xl"
            aria-label="Mobile navigation"
          >
            {/* Mobile Drawer Top Header */}
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 bg-slate-900 rounded flex items-center justify-center text-white font-mono text-[11px] font-semibold">
                  KB
                </div>
                <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
                  {t.brand.name}
                </span>
              </div>

              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mobile Drawer Navigation Links */}
            <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-1">
              {renderNavigationLinks()}
            </nav>

            {/* Mobile Drawer Pinned Bottom User Profile & Sign Out */}
            {renderSidebarFooter()}
          </aside>
        </div>
      )}

      {/* RIGHT COLUMN: FIXED HEADER + INDEPENDENTLY SCROLLABLE MAIN VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        {/* Fixed Top Header Bar */}
        <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 z-30">
          {/* Left: Mobile Menu Trigger + Contextual Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap overflow-hidden">
              <span className="font-medium text-slate-800">{t.brand.name}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">
                {effectiveTab === 'dashboard' && t.nav.dashboard}
                {effectiveTab === 'workspace' && t.nav.workspace}
                {effectiveTab === 'users' && t.nav.users}
                {effectiveTab === 'settings' && t.nav.settings}
                {effectiveTab === 'profile' && t.nav.profile}
              </span>
            </div>
          </div>

          {/* Right Controls: Language Switcher */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-md"
              role="group"
              aria-label="Language selector"
            >
              {(['pt-BR', 'es', 'en'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    locale === loc
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {loc === 'pt-BR' ? 'PT-BR' : loc.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Scrollable Active View Content */}
        <main className="flex-1 overflow-y-auto p-6 sm:p-8">
          <div className="max-w-7xl w-full mx-auto">
            <Suspense
              fallback={
                <div className="py-16 text-center text-xs font-mono text-slate-500">
                  Loading workspace module...
                </div>
              }
            >
              {effectiveTab === 'dashboard' && (
                <DashboardView token={token} user={user} locale={locale} />
              )}
              {effectiveTab === 'workspace' && (
                <WorkspaceView token={token} user={user} locale={locale} />
              )}
              {effectiveTab === 'users' && isAdmin && (
                <UsersManagementView token={token} currentUser={user} locale={locale} />
              )}
              {effectiveTab === 'settings' && isAdmin && (
                <SettingsView token={token} locale={locale} />
              )}
              {effectiveTab === 'profile' && (
                <ProfileView
                  token={token}
                  user={user}
                  locale={locale}
                  requireAdminMfaSetup={requireAdminMfaSetup}
                  onUserUpdated={setUser}
                  onLocaleChange={setLocale}
                  onTokenUpdated={setToken}
                />
              )}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
