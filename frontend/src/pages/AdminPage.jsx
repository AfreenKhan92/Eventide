import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { CategoryBadge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { EventFormModal } from '../components/EventFormModal';
import { Icon } from '../components/Icons';
import { SearchFilters } from '../components/SearchFilters';
import { SeatMeter } from '../components/SeatMeter';
import { SkeletonRows } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useEventSearch } from '../hooks/useEventSearch';
import {
  formatCurrency,
  formatDateTime,
  isSoldOut,
  isStarted,
  pluralize,
  seatsSold,
} from '../utils/format';

function AdminStat({ icon, label, value, hint, tone }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
          {label}
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold leading-none text-mist-50">{value}</p>
      <p className="mt-1.5 text-xs text-mist-500">{hint}</p>
    </div>
  );
}

function AdminEventRow({ event, bookingStats, onEdit, onAddSeats, onDelete }) {
  const started = isStarted(event.dateTime);
  const soldOut = isSoldOut(event);
  const sold = seatsSold(event);

  return (
    <article className="card p-5">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-lg border border-white/10 bg-ink-900 px-2 py-1 font-mono text-[10px] font-semibold tracking-wide text-mist-300">
              {event.eventCode}
            </span>
            <CategoryBadge category={event.category} />
            {started ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-400">
                <Icon name="clock" className="h-3 w-3" />
                Past
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-lime-400/25 bg-lime-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-lime-300">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                Upcoming
              </span>
            )}
            {soldOut && (
              <span className="inline-flex items-center gap-1 rounded-full border border-coral-400/25 bg-coral-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-coral-300">
                Sold out
              </span>
            )}
          </div>

          <h3 className="mt-2.5 font-display text-xl font-bold text-mist-50">{event.name}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mist-400">
            <span className="flex items-center gap-1.5">
              <Icon name="map-pin" className="h-4 w-4 shrink-0 text-mist-500" />
              {event.venue}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-mist-500">
              <Icon name="calendar" className="h-3.5 w-3.5" />
              {formatDateTime(event.dateTime)}
            </span>
          </p>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-3 rounded-2xl border border-white/5 bg-white/[0.025] p-3 sm:grid-cols-4 sm:gap-5 sm:px-5 xl:w-[420px]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
              Price
            </p>
            <p className="mt-1 font-display text-sm font-bold text-mist-50">
              {formatCurrency(event.ticketPrice)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
              Sold
            </p>
            <p className="mt-1 font-display text-sm font-bold text-mist-50">
              {sold}
              <span className="text-xs font-medium text-mist-500">/{event.capacity}</span>
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
              Available
            </p>
            <p
              className={`mt-1 font-display text-sm font-bold ${
                soldOut ? 'text-coral-300' : 'text-lime-300'
              }`}
            >
              {event.seatsAvailable}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
              Bookings
            </p>
            <p className="mt-1 font-display text-sm font-bold text-mist-50">
              {bookingStats ? bookingStats.totalBookings.toLocaleString() : '—'}
            </p>
            <p className="mt-0.5 text-[10px] text-mist-500">
              {bookingStats ? `${bookingStats.cancelledBookings} cancelled` : 'Statistics unavailable'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary flex-1 px-3 sm:flex-none"
            onClick={() => onAddSeats(event)}
          >
            <Icon name="plus" className="h-4 w-4" />
            Seats
          </button>
          <button
            type="button"
            className="btn-secondary flex-1 px-3 sm:flex-none"
            onClick={() => onEdit(event)}
          >
            <Icon name="edit" className="h-4 w-4" />
            Edit
          </button>
          <button
            type="button"
            className="grid h-11 w-11 place-items-center rounded-xl border border-coral-400/25 bg-coral-400/10 text-coral-300 transition hover:bg-coral-400/20"
            onClick={() => onDelete(event)}
            aria-label={`Delete ${event.name}`}
            title="Delete event"
          >
            <Icon name="trash" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 border-t border-white/5 pt-4">
        <SeatMeter event={event} />
      </div>
    </article>
  );
}

export function AdminPage() {
  const { token, user } = useAuth();
  const { push } = useToast();
  const {
    filters,
    updateFilters,
    clearFilters,
    events,
    knownCategories,
    loading,
    error,
    refresh: refreshEvents,
  } = useEventSearch({ token, isAdmin: true, includePastDefault: true });

  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState(null);
  const [dashboardReloadKey, setDashboardReloadKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [seatsTarget, setSeatsTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setDashboardLoading(true);
    setDashboardError(null);

    api.events
      .adminStats(token, controller.signal)
      .then((data) => setDashboard(data))
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setDashboardError(errorMessage(requestError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setDashboardLoading(false);
      });

    return () => controller.abort();
  }, [token, dashboardReloadKey]);

  function refreshAll() {
    refreshEvents();
    setDashboardReloadKey((key) => key + 1);
  }

  const stats = useMemo(() => {
    const booked = events.reduce((sum, event) => sum + seatsSold(event), 0);
    const capacity = events.reduce((sum, event) => sum + event.capacity, 0);
    return {
      total: events.length,
      upcoming: events.filter((event) => !isStarted(event.dateTime)).length,
      bookable: events.filter((event) => !isStarted(event.dateTime) && event.seatsAvailable > 0)
        .length,
      sold: booked,
      capacity,
      soldOut: events.filter((event) => isSoldOut(event)).length,
      utilisation: capacity === 0 ? 0 : Math.round((booked / capacity) * 100),
    };
  }, [events]);

  const bookingStatsByEvent = useMemo(
    () => new Map((dashboard?.eventStats ?? []).map((item) => [item.eventId, item])),
    [dashboard],
  );

  const ordered = useMemo(() => {
    return [...events].sort((a, b) => {
      const aStarted = isStarted(a.dateTime);
      const bStarted = isStarted(b.dateTime);
      if (aStarted !== bStarted) return aStarted ? 1 : -1;
      const delta = new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime();
      return aStarted ? -delta : delta;
    });
  }, [events]);

  const hasFilters = Boolean(
    filters.q.trim() ||
      filters.category ||
      filters.venue.trim() ||
      filters.from ||
      filters.to ||
      filters.minPrice ||
      filters.maxPrice ||
      !filters.includePast,
  );

  function openCreate() {
    setEditTarget(null);
    setFormOpen(true);
  }

  function openEdit(event) {
    setEditTarget(event);
    setFormOpen(true);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api.events.remove(deleteTarget.id, token);
      push(`“${deleteTarget.name}” was deleted.`, 'success');
      setDeleteTarget(null);
      refreshAll();
    } catch (requestError) {
      push(errorMessage(requestError), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime-300">
            Admin studio
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-mist-50 sm:text-4xl">
            Event control room
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-mist-400">
            Create events, adjust pricing, release more seats and manage the catalogue. Actions are
            transactional and validated against live bookings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={refreshAll}
            disabled={loading || dashboardLoading}
          >
            <Icon
              name="refresh"
              className={`h-4 w-4 ${loading || dashboardLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Icon name="plus" className="h-4 w-4" />
            New event
          </button>
        </div>
      </header>

      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7"
        aria-label="Catalogue summary"
      >
        <AdminStat
          icon="calendar"
          label="Events"
          value={stats.total}
          hint={`${stats.upcoming} upcoming · ${stats.total - stats.upcoming} past`}
          tone="bg-lime-400/10 text-lime-300"
        />
        <AdminStat
          icon="seat"
          label="Seats sold"
          value={stats.sold.toLocaleString()}
          hint={`${stats.utilisation}% of ${stats.capacity.toLocaleString()} capacity`}
          tone="bg-aqua-400/10 text-aqua-300"
        />
        <AdminStat
          icon="ticket"
          label="Total bookings"
          value={dashboard?.summary.totalBookings.toLocaleString() ?? (dashboardLoading ? '…' : '—')}
          hint={
            dashboard
              ? `${dashboard.summary.confirmedBookings.toLocaleString()} confirmed`
              : dashboardLoading
                ? 'Loading statistics…'
                : 'Statistics unavailable'
          }
          tone="bg-violet-400/10 text-violet-300"
        />
        <AdminStat
          icon="alert"
          label="Cancelled bookings"
          value={dashboard?.summary.cancelledBookings.toLocaleString() ?? (dashboardLoading ? '…' : '—')}
          hint={
            dashboard
              ? 'across all events'
              : dashboardLoading
                ? 'Loading statistics…'
                : 'Statistics unavailable'
          }
          tone="bg-coral-400/10 text-coral-300"
        />
        <AdminStat
          icon="seat"
          label="Available seats"
          value={dashboard?.summary.availableSeats.toLocaleString() ?? (dashboardLoading ? '…' : '—')}
          hint={
            dashboard
              ? `of ${dashboard.summary.capacity.toLocaleString()} total capacity`
              : dashboardLoading
                ? 'Loading statistics…'
                : 'Statistics unavailable'
          }
          tone="bg-lime-400/10 text-lime-300"
        />
        <AdminStat
          icon="users"
          label="Bookable"
          value={stats.bookable}
          hint="upcoming events with seats on sale"
          tone="bg-violet-400/10 text-violet-300"
        />
        <AdminStat
          icon="alert"
          label="Sold out"
          value={stats.soldOut}
          hint="events awaiting more seats"
          tone="bg-coral-400/10 text-coral-300"
        />
      </section>

      {dashboardError && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral-400/25 bg-coral-400/10 px-4 py-3 text-sm text-coral-300"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            Dashboard statistics: {dashboardError}
          </span>
          <button type="button" onClick={refreshAll} className="btn-ghost text-coral-200">
            <Icon name="refresh" className="h-4 w-4" />
            Retry
          </button>
        </div>
      )}

      <SearchFilters
        value={filters}
        onChange={updateFilters}
        onClear={clearFilters}
        categories={knownCategories}
        isAdmin
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-mist-50">Catalogue</h2>
          <p className="mt-1 text-sm text-mist-500">
            {loading
              ? 'Loading events…'
              : `${ordered.length} ${ordered.length === 1 ? 'event' : 'events'} in view${
                  user ? ` · signed in as ${user.email}` : ''
                }`}
          </p>
        </div>
      </div>

      {error && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral-400/25 bg-coral-400/10 px-4 py-3 text-sm text-coral-300"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={refreshAll} className="btn-ghost text-coral-200">
            <Icon name="refresh" className="h-4 w-4" />
            Try again
          </button>
        </div>
      )}

      {loading && events.length === 0 && <SkeletonRows count={3} />}

      {!loading && !error && ordered.length === 0 && (
        <EmptyState
          icon={hasFilters ? 'search' : 'calendar'}
          title={hasFilters ? 'No events match those filters' : 'No events yet'}
          description={
            hasFilters
              ? 'Broaden the search or clear the filters to see the full catalogue.'
              : 'Create your first event and it will be available to book immediately.'
          }
          action={
            hasFilters ? (
              <button type="button" onClick={clearFilters} className="btn-primary">
                <Icon name="refresh" className="h-4 w-4" />
                Clear filters
              </button>
            ) : (
              <button type="button" onClick={openCreate} className="btn-primary">
                <Icon name="plus" className="h-4 w-4" />
                Create event
              </button>
            )
          }
        />
      )}

      {ordered.length > 0 && (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {ordered.map((event) => (
            <AdminEventRow
              key={event.id}
              event={event}
              bookingStats={bookingStatsByEvent.get(event.id)}
              onEdit={openEdit}
              onAddSeats={setSeatsTarget}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {formOpen && (
        <EventFormModal
          key={editTarget?.id ?? 'new-event'}
          event={editTarget}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            refreshAll();
          }}
        />
      )}

      {seatsTarget && (
        <AddSeatsModal
          key={seatsTarget.id}
          event={seatsTarget}
          onClose={() => setSeatsTarget(null)}
          onSaved={() => {
            setSeatsTarget(null);
            refreshAll();
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          open
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
          onConfirm={confirmDelete}
          title="Delete this event?"
          description={`“${deleteTarget.name}” (${pluralize(
            seatsSold(deleteTarget),
            'confirmed ticket',
          )}) will be permanently removed. Events with confirmed bookings cannot be deleted — cancel those bookings first.`}
          confirmLabel="Delete event"
          loading={deleting}
        />
      )}
    </div>
  );
}
