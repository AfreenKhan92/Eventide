import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';
import { Icon, LogoMark } from './Icons';

function navClass({ isActive }) {
  return `nav-link ${isActive ? 'nav-link-active' : ''}`;
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  const links = [
    { to: '/events', label: 'Events' },
    { to: '/bookings', label: 'My bookings' },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin studio' }] : []),
  ];

  return (
    <div className="app-shell">
      <div className="app-grid" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 h-[540px] w-[540px] -translate-x-1/2 rounded-full bg-radial-lime opacity-50 blur-3xl" />
        <div className="absolute -right-40 top-24 h-[420px] w-[420px] rounded-full bg-radial-aqua opacity-40 blur-3xl" />
        <div className="absolute -left-40 top-[58%] h-[420px] w-[420px] rounded-full bg-radial-coral opacity-30 blur-3xl" />
      </div>

      <a
        href="#main"
        className="sr-only z-[60] rounded-lg bg-lime-400 px-4 py-2 font-bold text-ink-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b border-white/5 bg-ink-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/events" className="group flex items-center gap-2.5" aria-label="Eventide home">
            <LogoMark className="h-8 w-8 transition group-hover:rotate-3" />
            <span className="font-display text-lg font-bold tracking-[0.18em] text-mist-50">
              EVENTIDE
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} className={navClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-lime-300 to-aqua-400 text-xs font-bold text-ink-950">
                {initials(user?.name)}
              </span>
              <div className="leading-tight">
                <p className="max-w-[120px] truncate text-xs font-semibold text-mist-100">
                  {user?.name}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                  {user?.role === 'admin' ? 'Admin' : 'Member'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-mist-400 transition hover:border-coral-400/30 hover:bg-coral-400/10 hover:text-coral-300"
              aria-label="Sign out"
              title="Sign out"
            >
              <Icon name="logout" className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-mist-200 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            <Icon name={menuOpen ? 'x' : 'menu'} className="h-5 w-5" />
          </button>
        </div>

        {menuOpen && (
          <div id="mobile-menu" className="border-t border-white/5 px-4 pb-4 pt-2 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile">
              {links.map((link) => (
                <NavLink key={link.to} to={link.to} className={navClass}>
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-lime-300 to-aqua-400 text-xs font-bold text-ink-950">
                  {initials(user?.name)}
                </span>
                <div>
                  <p className="text-sm font-semibold">{user?.name}</p>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-mist-500">
                    {user?.role === 'admin' ? 'Administrator' : 'Member'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="btn-ghost text-coral-300"
              >
                <Icon name="logout" className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main" className="relative mx-auto min-h-[calc(100vh-4rem)] max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Outlet />
      </main>

      <footer className="border-t border-white/5 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-mist-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <LogoMark className="h-5 w-5" />
            <span className="font-display font-semibold tracking-[0.16em] text-mist-400">EVENTIDE</span>
          </div>
          <p>One seat. One night. One story worth telling.</p>
          <p className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
            Built for the Incubyte TDD kata
          </p>
        </div>
      </footer>
    </div>
  );
}
