import { Link } from 'react-router-dom';
import { Icon, LogoMark } from './Icons';

const features = [
  {
    icon: 'shield',
    title: 'Atomic seat holds',
    text: 'Transactions and conditional updates mean inventory can never go negative.',
  },
  {
    icon: 'ticket',
    title: 'Instant confirmations',
    text: 'Book, review and cancel from one calm, focused workspace.',
  },
  {
    icon: 'sparkles',
    title: 'Curated discovery',
    text: 'Search by name, venue, category, date or price in a single pass.',
  },
];

const stats = [
  { value: '100%', label: 'Seat integrity' },
  { value: '1 tap', label: 'To reserve' },
  { value: '0', label: 'Double bookings' },
];

export function AuthShell({ kicker, title, subtitle, children, footer }) {
  return (
    <div className="app-shell lg:grid lg:min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <div className="app-grid" aria-hidden="true" />

      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-white/5 bg-ink-900/40 p-10 lg:flex xl:p-14">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full bg-radial-lime opacity-60 blur-3xl" />
          <div className="absolute bottom-0 right-0 h-[380px] w-[380px] rounded-full bg-radial-aqua opacity-40 blur-3xl" />
        </div>

        <Link
          to="/events"
          className="relative flex items-center gap-2.5"
          aria-label="Eventide home"
        >
          <LogoMark className="h-9 w-9" />
          <span className="font-display text-lg font-bold tracking-[0.18em] text-mist-50">
            EVENTIDE
          </span>
        </Link>

        <div className="relative max-w-lg py-10">
          <span className="chip border-lime-400/25 bg-lime-400/10 text-lime-300">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
            The ticket desk, reimagined
          </span>
          <h1 className="mt-6 font-display text-4xl font-bold leading-[1.08] text-mist-50 xl:text-5xl">
            Where nights
            <br />
            become <span className="text-gradient">stories.</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-mist-400">
            Eventide pairs a fast, elegant booking flow with a rigorously tested inventory engine.
            Pick your seats with confidence — every reservation is confirmed exactly once.
          </p>

          <ul className="mt-9 space-y-4">
            {features.map((feature) => (
              <li key={feature.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-lime-300">
                  <Icon name={feature.icon} className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-mist-100">{feature.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-mist-500">{feature.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative grid grid-cols-3 gap-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 backdrop-blur"
            >
              <p className="font-display text-lg font-bold text-mist-50">{stat.value}</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </aside>

      <main className="relative flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
        <div className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden" aria-hidden="true">
          <div className="absolute -top-32 left-1/2 h-[380px] w-[380px] -translate-x-1/2 rounded-full bg-radial-lime opacity-50 blur-3xl" />
        </div>

        <div className="relative w-full max-w-md">
          <Link
            to="/events"
            className="mb-8 flex items-center justify-center gap-2.5 lg:hidden"
            aria-label="Eventide home"
          >
            <LogoMark className="h-9 w-9" />
            <span className="font-display text-lg font-bold tracking-[0.18em] text-mist-50">
              EVENTIDE
            </span>
          </Link>

          <div className="card p-6 sm:p-8">
            {kicker && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime-300">
                {kicker}
              </p>
            )}
            <h2 className="mt-2 font-display text-2xl font-bold text-mist-50 sm:text-3xl">{title}</h2>
            {subtitle && <p className="mt-2 text-sm leading-6 text-mist-400">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>

          {footer && <div className="mt-6 text-center text-sm text-mist-400">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
