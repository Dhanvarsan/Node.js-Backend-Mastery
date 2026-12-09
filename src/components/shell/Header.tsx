import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { SearchTrigger } from './SearchTrigger';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenMobileNav: () => void;
  mobileNavOpen: boolean;
}

export const Header = forwardRef<HTMLButtonElement, Props>(function Header(
  { collapsed, onToggleCollapsed, onOpenMobileNav, mobileNavOpen },
  menuRef,
) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-bg px-3 sm:gap-3 sm:px-4">
      <button
        ref={menuRef}
        type="button"
        className="btn btn-ghost btn-icon lg:hidden"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
        aria-expanded={mobileNavOpen}
        aria-controls="mobile-nav"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon hidden lg:inline-flex"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-pressed={collapsed}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
        ) : (
          <PanelLeftClose className="size-[18px]" aria-hidden="true" />
        )}
      </button>
      <Link to="/dashboard" className="hidden shrink-0 text-sm font-semibold sm:block lg:hidden">
        Node<span className="text-accent">.js</span> Mastery
      </Link>
      <div className="flex flex-1 justify-center sm:justify-start lg:justify-start">
        <SearchTrigger />
      </div>
      <ThemeToggle />
    </header>
  );
});
