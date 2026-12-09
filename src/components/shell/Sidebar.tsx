import {
  Activity,
  Database,
  LayoutDashboard,
  MessagesSquare,
  Rocket,
  Route,
  Server,
  Terminal,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  getLessonBySlug,
  getLessonsInOrder,
  getModules,
} from '../../features/curriculum/selectors';
import { useProgress } from '../../features/progress/ProgressContext';
import { moduleSummary } from '../../features/progress/selectors';
import type { ModuleId } from '../../types';

const moduleIcons: Record<ModuleId, LucideIcon> = {
  'node-fundamentals': Terminal,
  'express-nestjs': Server,
  postgresql: Database,
  production: Activity,
  'final-project': Rocket,
};

interface ItemProps {
  to: string;
  icon: LucideIcon;
  label: string;
  collapsed: boolean;
  active?: boolean; // override NavLink matching
  end?: boolean;
  meta?: string;
  onNavigate?: () => void;
}

function NavItem({ to, icon: Icon, label, collapsed, active, end, meta, onNavigate }: ItemProps) {
  const base =
    'group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors';
  const cls = (isActive: boolean) =>
    `${base} ${collapsed ? 'justify-center px-0' : ''} ${
      isActive ? 'bg-raised text-accent' : 'text-muted hover:bg-raised hover:text-text'
    }`;
  const content = (isActive: boolean) => (
    <>
      {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" aria-hidden="true" />}
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {collapsed ? (
        <>
          <span className="sr-only">{label}</span>
          <span
            role="presentation"
            className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-raised px-2 py-1 text-xs text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            {label}
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {meta && <span className="text-xs tabular-nums text-muted">{meta}</span>}
        </>
      )}
    </>
  );

  if (active !== undefined) {
    return (
      <Link to={to} onClick={onNavigate} className={cls(active)} aria-current={active ? 'page' : undefined}>
        {content(active)}
      </Link>
    );
  }
  return (
    <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => cls(isActive)}>
      {({ isActive }) => content(isActive)}
    </NavLink>
  );
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const { state } = useProgress();
  const catalogue = getLessonsInOrder();

  // A lesson highlights its owning module.
  let activeModuleId: string | undefined;
  const moduleMatch = /^\/modules\/([^/]+)/.exec(pathname);
  const lessonMatch = /^\/lessons\/([^/]+)/.exec(pathname);
  if (moduleMatch) activeModuleId = moduleMatch[1];
  else if (lessonMatch) activeModuleId = getLessonBySlug(decodeURIComponent(lessonMatch[1]))?.moduleId;

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 p-2">
      <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" collapsed={collapsed} onNavigate={onNavigate} />
      <NavItem to="/roadmap" icon={Route} label="45-Day Roadmap" collapsed={collapsed} onNavigate={onNavigate} />
      <div className="my-2 border-t border-border" role="separator" />
      {!collapsed && (
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Modules</p>
      )}
      {getModules().map((m) => {
        const s = moduleSummary(catalogue, state, m);
        return (
          <NavItem
            key={m.id}
            to={`/modules/${m.id}`}
            icon={moduleIcons[m.id]}
            label={m.sidebarLabel}
            collapsed={collapsed}
            active={activeModuleId === m.id}
            meta={`${s.completed}/${s.total}`}
            onNavigate={onNavigate}
          />
        );
      })}
      <div className="my-2 border-t border-border" role="separator" />
      <NavItem to="/interview" icon={MessagesSquare} label="Interview Questions" collapsed={collapsed} onNavigate={onNavigate} />
      <NavItem to="/progress" icon={TrendingUp} label="My Progress" collapsed={collapsed} onNavigate={onNavigate} />
    </nav>
  );
}
