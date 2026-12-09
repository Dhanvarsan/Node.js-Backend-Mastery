import { AlertTriangle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Header } from '../components/shell/Header';
import { MobileNav } from '../components/shell/MobileNav';
import { SidebarNav } from '../components/shell/Sidebar';
import { useProgress } from '../features/progress/ProgressContext';

export function AppShell() {
  const { state, setSidebarCollapsed, saveFailed, storageStatus } = useProgress();
  const collapsed = state.preferences.sidebarCollapsed;
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const { pathname, search } = useLocation();

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    menuButtonRef.current?.focus(); // restore focus to the trigger
  }, []);

  // Close the drawer on navigation; reset scroll for new pages.
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname, search]);

  return (
    <div className="min-h-screen bg-bg text-text">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent"
      >
        Skip to main content
      </a>

      <aside
        className="fixed inset-y-0 left-0 z-20 hidden flex-col border-r border-border bg-panel lg:flex"
        style={{ width: collapsed ? 'var(--rail-width)' : 'var(--sidebar-width)' }}
      >
        <div className={`flex h-14 shrink-0 items-center border-b border-border ${collapsed ? 'justify-center' : 'px-4'}`}>
          <Link to="/dashboard" className="flex items-center gap-2 text-sm font-semibold" aria-label="Node.js Backend Mastery home">
            <span className="grid size-7 place-items-center rounded-md bg-accent font-mono text-xs font-bold text-on-accent">
              {'>_'}
            </span>
            {!collapsed && (
              <span className="truncate">
                Backend Mastery <span className="font-normal text-muted">45d</span>
              </span>
            )}
          </Link>
        </div>
        {/* The collapsed rail must not clip hover tooltips, so it does not scroll. */}
        <div className={collapsed ? 'flex-1' : 'flex-1 overflow-y-auto'}>
          <SidebarNav collapsed={collapsed} />
        </div>
      </aside>

      <MobileNav open={mobileOpen} onClose={closeMobile} />

      <div
        className="flex min-h-screen min-w-0 flex-col transition-[padding] duration-150 lg:pl-[var(--sidebar-pad)]"
        style={{ ['--sidebar-pad' as string]: collapsed ? 'var(--rail-width)' : 'var(--sidebar-width)' }}
      >
        <Header
          ref={menuButtonRef}
          collapsed={collapsed}
          onToggleCollapsed={() => setSidebarCollapsed(!collapsed)}
          onOpenMobileNav={() => setMobileOpen(true)}
          mobileNavOpen={mobileOpen}
        />
        {saveFailed && (
          <div role="status" className="flex items-start gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {storageStatus === 'newer-version'
                ? 'Saved progress was written by a newer version of this app. Changes are not saved in this session.'
                : 'Browser storage is unavailable or full. Your changes are not saved and will be lost on reload.'}
            </span>
          </div>
        )}
        <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <footer className="border-t border-border px-4 py-4 text-xs text-muted sm:px-6">
          Progress is stored only in this browser (LocalStorage). No account, no server.
        </footer>
      </div>
    </div>
  );
}
