import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import { CategoryBadge, StatusBadge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { SkeletonRows } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  formatCurrency,
  formatShortDate,
  formatTime,
  isStarted,
  pluralize,
} from '../utils/format';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'cancelled', label: 'Cancelled' },
];

function BookingRow({ booking, onCancel }) {
  const { event } = booking;
  const date = new Date(event.dateTime);
  const month = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date);
  const day = new Intl.DateTimeFormat('en-US', { day: '2-digit' }).format(date);
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date);
  const confirmed = booking.status === 'confirmed';
  const started = isStarted(event.dateTime);
  const cancellable = confirmed && !started;

  return (
    <article
      className={`card ticket-stub relative overflow-hidden p-5 ${
        confirmed ? '' : 'opacity-80'
      }`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <div
            className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl border text-center leading-none ${
              confirmed
                ? 'border-white/10 bg-ink-800'
                : 'border-white/5 bg-ink-900'
            }`}
          >
            <span
              className={`text-[10px] font-bold uppercase tracking-[0.14em] ${
                confirmed ? 'text-lime-300' : 'text-mist-500'
              }`}
            >
              {month}
            </span>
            <span className="font-display text-2xl font-bold text-mist-50">{day}</span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={booking.status} />
              <CategoryBadge category={event.category} />
              {confirmed && started && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-400">
                  <Icon name="clock" className="h-3 w-3" />
                  Started
                </span>
              )}
            </div>
            <h3 className="mt-2 truncate font-display text-xl font-bold text-mist-50">
              {event.name}
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-mist-400">
              <Icon name="map-pin" className="h-4 w-4 shrink-0 text-mist-500" />
              <span className="truncate">{event.venue}</span>
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist-500">
              <span className="flex items-center gap-1.5">
                <Icon name="calendar" className="h-3.5 w-3.5" />
                {weekday}, {formatShortDate(event.dateTime)} · {formatTime(event.dateTime)}
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="ticket" className="h-3.5 w-3.5" />
                Ref {booking.id.slice(-8).toUpperCase()}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-5 border-t border-white/5 pt-4 lg:w-[320px] lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="min-w-0">
            <p className="font-display text-xl font-bold text-mist-50">
              {formatCurrency(booking.totalPrice)}
            </p>
            <p className="mt-0.5 text-xs text-mist-500">
              {formatCurrency(booking.unitPrice)} × {pluralize(booking.tickets, 'ticket')}
            </p>
            <p className="mt-1 text-[11px] text-mist-500">
              {confirmed
                ? `Booked ${formatShortDate(booking.bookedAt)}`
                : `Cancelled ${formatShortDate(booking.cancelledAt || booking.bookedAt)}`}
            </p>
          </div>

          {confirmed ? (
            cancellable ? (
              <button type="button" className="btn-danger shrink-0" onClick={() => onCancel(booking)}>
                <Icon name="x" className="h-4 w-4" />
                Cancel
              </button>
            ) : (
              <span
                className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-center text-[11px] font-semibold leading-4 text-mist-500"
                title="Cancellation closes when the event starts"
              >
                Cancellation
                <br />
                closed
              </span>
            )
          ) : (
            <span className="shrink-0 text-right text-[11px] font-medium leading-4 text-mist-500">
              Seats returned
              <br />
              to inventory
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function BookingsPage() {
  const { token } = useAuth();
  const { push } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api.bookings
      .mine(token, controller.signal)
      .then((data) => {
        setBookings(data);
        setLoading(false);
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setError(errorMessage(requestError));
        setLoading(false);
      });

    return () => controller.abort();
  }, [token, reloadKey]);

  const stats = useMemo(() => {
    const confirmed = bookings.filter((booking) => booking.status === 'confirmed');
    const upcoming = confirmed.filter((booking) => !isStarted(booking.event.dateTime));
    const past = confirmed.filter((booking) => isStarted(booking.event.dateTime));
    return {
      upcoming: upcoming.length,
      past: past.length,
      tickets: confirmed.reduce((sum, booking) => sum + booking.tickets, 0),
      spend: confirmed.reduce((sum, booking) => sum + Number(booking.totalPrice), 0),
      cancelled: bookings.length - confirmed.length,
    };
  }, [bookings]);

  const counts = useMemo(
    () => ({
      all: bookings.length,
      upcoming: stats.upcoming,
      past: stats.past,
      cancelled: stats.cancelled,
    }),
    [bookings.length, stats.upcoming, stats.past, stats.cancelled],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      const started = isStarted(booking.event.dateTime);
      if (tab === 'upcoming' && (booking.status !== 'confirmed' || started)) return false;
      if (tab === 'past' && (booking.status !== 'confirmed' || !started)) return false;
      if (tab === 'cancelled' && booking.status !== 'cancelled') return false;
      if (!term) return true;
      return (
        booking.event.name.toLowerCase().includes(term) ||
        booking.event.venue.toLowerCase().includes(term) ||
        booking.event.eventCode.toLowerCase().includes(term)
      );
    });
  }, [bookings, tab, search]);

  async function confirmCancel() {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const updated = await api.bookings.cancel(cancelTarget.id, token);
      setBookings((current) =>
        current.map((booking) => (booking.id === updated.id ? updated : booking)),
      );
      push(
        `Booking cancelled. ${pluralize(updated.tickets, 'seat')} returned to inventory.`,
        'success',
      );
      setCancelTarget(null);
    } catch (requestError) {
      push(errorMessage(requestError), 'error');
    } finally {
      setCancelling(false);
    }
  }

  function resetView() {
    setTab('all');
    setSearch('');
  }

  const hasViewFilter = tab !== 'all' || search.trim() !== '';
  const emptyDescription = search.trim()
    ? 'Adjust your search or selected tab to find another reservation.'
    : tab === 'upcoming'
      ? 'Confirmed reservations for future events will appear here.'
      : tab === 'past'
        ? 'Confirmed reservations for events that have started will appear here.'
        : tab === 'cancelled'
          ? 'Bookings you cancel will remain here with their cancellation date.'
          : hasViewFilter
            ? 'Choose another tab to see your other reservations.'
            : 'Your first great night is one click away. Browse events and reserve a seat in seconds.';

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime-300">
            Your wallet
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-mist-50 sm:text-4xl">
            My bookings
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-mist-400">
            Every confirmed reservation, receipt and cancellation in one place. Seats are returned
            to inventory the moment you cancel.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="btn-secondary"
            disabled={loading}
          >
            <Icon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link to="/events" className="btn-primary">
            <Icon name="search" className="h-4 w-4" />
            Browse events
          </Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Booking summary">
        <div className="card p-5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
            <Icon name="calendar" className="h-3.5 w-3.5 text-lime-400/80" />
            Upcoming experiences
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-mist-50">{stats.upcoming}</p>
          <p className="mt-1 text-xs text-mist-500">confirmed events still ahead</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
            <Icon name="ticket" className="h-3.5 w-3.5 text-aqua-400/80" />
            Tickets held
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-mist-50">{stats.tickets}</p>
          <p className="mt-1 text-xs text-mist-500">across confirmed bookings</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
            <Icon name="shield" className="h-3.5 w-3.5 text-coral-400/80" />
            Total spent
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-mist-50">
            {formatCurrency(stats.spend)}
          </p>
          <p className="mt-1 text-xs text-mist-500">confirmed bookings only</p>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter bookings">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  tab === item.id
                    ? 'bg-white/10 text-mist-50'
                    : 'text-mist-400 hover:bg-white/5 hover:text-mist-100'
                }`}
              >
                {item.label}
                <span className="ml-2 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-mist-400">
                  {counts[item.id]}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a booking…"
              aria-label="Search bookings"
              className="input h-11 pl-10 [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
        </div>
      </section>

      {error && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral-400/25 bg-coral-400/10 px-4 py-3 text-sm text-coral-300"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="btn-ghost text-coral-200"
          >
            <Icon name="refresh" className="h-4 w-4" />
            Try again
          </button>
        </div>
      )}

      {loading && bookings.length === 0 && <SkeletonRows count={3} />}

      {!loading && !error && visible.length === 0 && (
        <EmptyState
          icon={hasViewFilter ? 'search' : 'ticket'}
          title={hasViewFilter ? 'Nothing in this view' : 'No bookings yet'}
          description={emptyDescription}
          action={
            hasViewFilter ? (
              <button type="button" onClick={resetView} className="btn-primary">
                <Icon name="refresh" className="h-4 w-4" />
                Reset view
              </button>
            ) : (
              <Link to="/events" className="btn-primary">
                <Icon name="search" className="h-4 w-4" />
                Discover events
              </Link>
            )
          }
        />
      )}

      {visible.length > 0 && (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {visible.map((booking) => (
            <BookingRow key={booking.id} booking={booking} onCancel={setCancelTarget} />
          ))}
        </div>
      )}

      {cancelTarget && (
        <ConfirmDialog
          open
          onClose={() => {
            if (!cancelling) setCancelTarget(null);
          }}
          onConfirm={confirmCancel}
          title="Cancel this booking?"
          description={`${cancelTarget.event.name} — ${pluralize(
            cancelTarget.tickets,
            'seat',
          )}. This releases your seats back to inventory immediately and cannot be undone.`}
          confirmLabel="Cancel booking"
          loading={cancelling}
        />
      )}
    </div>
  );
}
