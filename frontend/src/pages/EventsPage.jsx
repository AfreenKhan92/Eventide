import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingModal } from '../components/BookingModal';
import { EmptyState } from '../components/EmptyState';
import { EventCard } from '../components/EventCard';
import { Icon } from '../components/Icons';
import { SearchFilters } from '../components/SearchFilters';
import { SkeletonGrid } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useEventSearch } from '../hooks/useEventSearch';
import { isStarted } from '../utils/format';

const seatFormatter = new Intl.NumberFormat('en-US');

function StatCard({ icon, label, value, tone }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 backdrop-blur">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
        <Icon name={icon} className="h-4 w-4" />
      </span>
      <p className="mt-3 font-display text-2xl font-bold leading-none text-mist-50">{value}</p>
      <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
        {label}
      </p>
    </div>
  );
}

export function EventsPage() {
  const { token, isAdmin } = useAuth();
  const {
    filters,
    updateFilters,
    clearFilters,
    events,
    knownCategories,
    loading,
    error,
    refresh,
  } = useEventSearch({ token, isAdmin });
  const [bookingTarget, setBookingTarget] = useState(null);

  const stats = useMemo(() => {
    const upcoming = events.filter((event) => !isStarted(event.dateTime)).length;
    const seats = events.reduce((sum, event) => sum + event.seatsAvailable, 0);
    const categories = new Set(events.map((event) => event.category)).size;
    return { upcoming, seats, categories };
  }, [events]);

  const hasFilters = Boolean(
    filters.q.trim() ||
      filters.category ||
      filters.venue.trim() ||
      filters.from ||
      filters.to ||
      filters.minPrice ||
      filters.maxPrice ||
      (isAdmin && filters.includePast),
  );

  const initialLoading = loading && events.length === 0;
  const heading = isAdmin && filters.includePast ? 'Event catalogue' : 'Upcoming events';

  function scrollToDiscover() {
    document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-ink-900/50 px-6 py-10 shadow-card sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -right-24 -top-28 h-[360px] w-[360px] rounded-full bg-radial-lime opacity-60 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 h-[320px] w-[320px] rounded-full bg-radial-aqua opacity-30 blur-3xl" />
          <div className="absolute inset-0 bg-grid-faint opacity-20 [background-size:42px_42px]" />
        </div>

        <div className="relative grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <span className="chip border-lime-400/25 bg-lime-400/10 text-lime-300">
              <span className="h-1.5 w-1.5 rounded-full bg-lime-400 animate-pulse" />
              Live seat inventory
            </span>
            <h1 className="mt-5 max-w-2xl font-display text-4xl font-bold leading-[1.05] text-mist-50 sm:text-5xl">
              Find your next
              <br />
              <span className="text-gradient">great night.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-mist-400 sm:text-base">
              Concerts, conferences, sports and theatre — discovered in seconds and reserved with
              seats that are guaranteed to exist. No queues, no double bookings.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={scrollToDiscover} className="btn-primary">
                Explore events
                <Icon name="arrow-right" className="h-4 w-4" />
              </button>
              <Link to="/bookings" className="btn-secondary">
                <Icon name="ticket" className="h-4 w-4" />
                My bookings
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <StatCard
              icon="calendar"
              label="Upcoming events"
              value={initialLoading ? '—' : stats.upcoming}
              tone="bg-lime-400/10 text-lime-300"
            />
            <StatCard
              icon="seat"
              label="Seats available"
              value={initialLoading ? '—' : seatFormatter.format(stats.seats)}
              tone="bg-aqua-400/10 text-aqua-300"
            />
            <StatCard
              icon="sparkles"
              label="Categories"
              value={initialLoading ? '—' : stats.categories}
              tone="bg-coral-400/10 text-coral-300"
            />
            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                <Icon name="shield" className="h-3.5 w-3.5 text-lime-400/80" />
                Guaranteed
              </div>
              <p className="mt-3 font-display text-sm font-bold leading-5 text-mist-100">
                Every reservation is confirmed exactly once.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="discover" className="scroll-mt-24 space-y-4">
        <SearchFilters
          value={filters}
          onChange={updateFilters}
          onClear={clearFilters}
          categories={knownCategories}
          isAdmin={isAdmin}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-mist-50">{heading}</h2>
            <p className="mt-1 text-sm text-mist-500">
              {loading
                ? 'Updating results…'
                : `${events.length} ${events.length === 1 ? 'event' : 'events'} • sorted by soonest start`}
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="btn-ghost"
            disabled={loading}
            aria-label="Refresh events"
          >
            <Icon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading && events.length > 0 && (
          <div className="h-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full w-1/3 animate-shimmer rounded-full bg-lime-400" />
          </div>
        )}

        {error && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral-400/25 bg-coral-400/10 px-4 py-3 text-sm text-coral-300"
            role="alert"
          >
            <span className="flex items-center gap-2">
              <Icon name="alert" className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <button type="button" onClick={refresh} className="btn-ghost text-coral-200">
              <Icon name="refresh" className="h-4 w-4" />
              Try again
            </button>
          </div>
        )}

        {initialLoading && <SkeletonGrid count={6} />}

        {!initialLoading && events.length > 0 && (
          <div
            className={`grid gap-5 transition-opacity duration-300 sm:grid-cols-2 xl:grid-cols-3 ${
              loading ? 'opacity-60' : 'opacity-100'
            }`}
          >
            {events.map((event, index) => (
              <div
                key={event.id}
                className="animate-fade-up"
                style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
              >
                <EventCard event={event} onBook={setBookingTarget} />
              </div>
            ))}
          </div>
        )}

        {!initialLoading && !error && events.length === 0 && (
          <EmptyState
            icon={hasFilters ? 'search' : 'calendar'}
            title={hasFilters ? 'No events match those filters' : 'The calendar is quiet'}
            description={
              hasFilters
                ? 'Try a broader search, another category, or clear the filters to see everything on sale.'
                : isAdmin
                  ? 'Create the first event in the admin studio and it will appear here instantly.'
                  : 'New events will appear here as soon as they are announced. Check back soon.'
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="btn-primary">
                  <Icon name="refresh" className="h-4 w-4" />
                  Clear filters
                </button>
              ) : isAdmin ? (
                <Link to="/admin" className="btn-primary">
                  <Icon name="plus" className="h-4 w-4" />
                  Open admin studio
                </Link>
              ) : (
                <Link to="/bookings" className="btn-secondary">
                  <Icon name="ticket" className="h-4 w-4" />
                  View my bookings
                </Link>
              )
            }
          />
        )}
      </section>

      {bookingTarget && (
        <BookingModal
          event={bookingTarget}
          onClose={() => setBookingTarget(null)}
          onBooked={refresh}
        />
      )}
    </div>
  );
}
