import { Link } from 'react-router-dom';
import { Icon, LogoMark } from '../components/Icons';

export function NotFoundPage() {
  return (
    <div className="app-shell grid min-h-screen place-items-center px-4 py-12">
      <div className="app-grid" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-0 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-radial-lime opacity-50 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 h-[320px] w-[320px] rounded-full bg-radial-aqua opacity-30 blur-3xl" />
      </div>

      <div className="relative w-full max-w-lg text-center">
        <Link to="/events" className="inline-flex items-center gap-2.5" aria-label="Eventide home">
          <LogoMark className="h-9 w-9" />
          <span className="font-display text-lg font-bold tracking-[0.18em] text-mist-50">
            EVENTIDE
          </span>
        </Link>

        <p className="mt-10 font-display text-[6rem] font-bold leading-none text-gradient sm:text-[7rem]">
          404
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-mist-50 sm:text-3xl">
          This page missed the show.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-mist-400">
          The link may be outdated, or the event moved on. The good news: there is always something
          worth seeing back at the box office.
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/events" className="btn-primary">
            <Icon name="calendar" className="h-4 w-4" />
            Browse events
          </Link>
          <Link to="/bookings" className="btn-secondary">
            <Icon name="ticket" className="h-4 w-4" />
            My bookings
          </Link>
        </div>

        <p className="mt-10 text-[10px] font-semibold uppercase tracking-[0.2em] text-mist-600">
          Eventide · One seat. One night. One story.
        </p>
      </div>
    </div>
  );
}
