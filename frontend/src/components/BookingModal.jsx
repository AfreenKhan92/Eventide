import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Icon } from './Icons';
import { Modal } from './Modal';
import { SeatMeter } from './SeatMeter';
import {
  formatCurrency,
  formatDateTime,
  isStarted,
  isSoldOut,
  pluralize,
  toDateTimeLocal,
  totalFor,
} from '../utils/format';

function newIdempotencyKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `booking-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function BookingModal({ event, onClose, onBooked }) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [booking, setBooking] = useState(null);
  const [idempotencyKey] = useState(newIdempotencyKey);

  const max = event.seatsAvailable;
  const total = totalFor(event.ticketPrice, tickets);
  const unavailable = isStarted(event.dateTime) || isSoldOut(event);

  function setCount(next) {
    const number = Number(next);
    if (Number.isNaN(number)) return;
    setTickets(Math.min(max, Math.max(1, Math.trunc(number))));
  }

  async function submit() {
    if (submitting || unavailable) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.events.book(event.id, tickets, token, idempotencyKey);
      setBooking(result);
      onBooked?.(result);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  if (booking) {
    return (
      <Modal
        open
        onClose={onClose}
        title="You're in."
        description="Your seats are reserved. The details are waiting in My bookings."
        size="sm"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Keep browsing
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onClose();
                navigate('/bookings');
              }}
            >
              <Icon name="ticket" className="h-4 w-4" />
              View my bookings
            </button>
          </div>
        }
      >
        <div className="flex flex-col items-center py-2 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-lime-400/15 text-lime-300 animate-pulse-ring">
            <Icon name="check" className="h-8 w-8" strokeWidth={2.4} />
          </span>
          <p className="mt-4 font-display text-lg font-bold text-mist-50">{event.name}</p>
          <p className="mt-1 text-sm text-mist-400">{formatDateTime(event.dateTime)}</p>

          <dl className="mt-6 w-full space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-left text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-mist-400">Booking reference</dt>
              <dd className="font-mono text-xs font-semibold text-mist-200">
                {booking.id.slice(-8).toUpperCase()}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-mist-400">Seats</dt>
              <dd className="font-semibold">{pluralize(booking.tickets, 'ticket')}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-white/10 pt-2">
              <dt className="text-mist-400">Total paid</dt>
              <dd className="font-display text-base font-bold text-lime-300">
                {formatCurrency(booking.totalPrice)}
              </dd>
            </div>
          </dl>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={submitting ? undefined : onClose}
      title="Reserve your seats"
      description="Choose how many seats you need. Your total updates instantly."
      size="md"
      closeOnBackdrop={!submitting}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
              Total
            </p>
            <p className="font-display text-xl font-bold text-mist-50">{formatCurrency(total)}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={submit}
              disabled={submitting || unavailable || tickets < 1 || tickets > max}
            >
              {submitting ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" />
              ) : (
                <Icon name="ticket" className="h-4 w-4" />
              )}
              {submitting ? 'Reserving…' : 'Confirm booking'}
            </button>
          </div>
        </div>
      }
    >
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-lg font-bold text-mist-50">{event.name}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-mist-400">
              <Icon name="map-pin" className="h-4 w-4" />
              {event.venue}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-mist-400">
              <Icon name="calendar" className="h-4 w-4" />
              {formatDateTime(event.dateTime)}
            </p>
          </div>
          <p className="whitespace-nowrap font-display text-lg font-bold text-lime-300">
            {formatCurrency(event.ticketPrice)}
            <span className="block text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
              per seat
            </span>
          </p>
        </div>
        <div className="mt-4">
          <SeatMeter event={event} compact />
        </div>
      </div>

      {unavailable && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          {isSoldOut(event) ? 'This event is sold out.' : 'This event has already started.'}
        </div>
      )}

      <div className="mt-5">
        <span className="label">Number of seats</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="grid h-12 w-12 place-items-center rounded-xl border border-white/10 bg-white/5 text-mist-200 transition hover:bg-white/10 disabled:opacity-30"
            onClick={() => setCount(tickets - 1)}
            disabled={tickets <= 1}
            aria-label="Remove one seat"
          >
            <Icon name="minus" className="h-5 w-5" />
          </button>
          <input
            type="number"
            min={1}
            max={max}
            value={tickets}
            onChange={(event_) => setCount(event_.target.value)}
            className="h-12 w-24 rounded-xl border border-white/10 bg-ink-900/80 text-center font-display text-xl font-bold text-mist-50 focus:border-lime-400/60 focus:outline-none focus:ring-2 focus:ring-lime-400/15"
            aria-label="Ticket quantity"
          />
          <button
            type="button"
            className="grid h-12 w-12 place-items-center rounded-xl border border-white/10 bg-white/5 text-mist-200 transition hover:bg-white/10 disabled:opacity-30"
            onClick={() => setCount(tickets + 1)}
            disabled={tickets >= max}
            aria-label="Add one seat"
          >
            <Icon name="plus" className="h-5 w-5" />
          </button>
          <p className="ml-1 text-xs leading-5 text-mist-500">
            Up to {pluralize(max, 'seat')}
            <br />
            available right now
          </p>
        </div>
      </div>

      {error && (
        <div
          className="mt-4 flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300"
          role="alert"
        >
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-mist-500">
        <Icon name="shield" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-400/70" />
        Seats are reserved atomically. If two people tap at the same moment, only the available
        seats are sold — never more.
      </p>
      <p className="mt-2 text-[10px] text-mist-600">
        Local time shown. Booking starts {toDateTimeLocal(event.dateTime)}.
      </p>
    </Modal>
  );
}
