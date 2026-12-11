import { useState } from 'react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatShortDate, pluralize } from '../utils/format';
import { Icon } from './Icons';
import { Modal } from './Modal';

const MAX_SEATS = 1_000_000;
const PRESETS = [10, 25, 50, 100];

export function AddSeatsModal({ event, onClose, onSaved }) {
  const { token } = useAuth();
  const { push } = useToast();
  const [value, setValue] = useState('10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const count = Number(value);
  const valid = value !== '' && Number.isInteger(count) && count >= 1;
  const wouldExceed = valid && event.capacity + count > MAX_SEATS;
  const previewSeats = valid && !wouldExceed ? count : 0;

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) return;

    if (!valid) {
      setError('Enter a whole number of seats to add (minimum 1).');
      return;
    }
    if (wouldExceed) {
      setError('The resulting capacity would exceed the supported maximum of 1,000,000 seats.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.events.addSeats(event.id, count, token);
      push(`${pluralize(count, 'seat')} added to ${event.name}.`, 'success');
      onSaved(updated);
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={submitting ? undefined : onClose}
      title="Add seats"
      description="Release more inventory for this event. Capacity and availability grow together."
      size="md"
      closeOnBackdrop={!submitting}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="hidden text-xs text-mist-500 sm:block">
            {formatShortDate(event.dateTime)}
          </p>
          <div className="flex gap-2 sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              form="add-seats-form"
              className="btn-primary"
              disabled={submitting || !valid || wouldExceed}
            >
              {submitting ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" />
              ) : (
                <Icon name="plus" className="h-4 w-4" />
              )}
              {submitting ? 'Adding…' : 'Add seats'}
            </button>
          </div>
        </div>
      }
    >
      <form id="add-seats-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-lg font-bold text-mist-50">{event.name}</p>
              <p className="mt-1 text-sm text-mist-400">{event.venue}</p>
              <p className="mt-1 text-xs text-mist-500">{formatDateTime(event.dateTime)}</p>
            </div>
            <span className="shrink-0 rounded-lg border border-white/10 bg-ink-900 px-2.5 py-1 font-mono text-[11px] font-semibold text-mist-300">
              {event.eventCode}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-ink-900/70 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                Available now
              </p>
              <p className="mt-0.5 font-display text-lg font-bold text-mist-50">
                {event.seatsAvailable}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-ink-900/70 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                Total capacity
              </p>
              <p className="mt-0.5 font-display text-lg font-bold text-mist-50">{event.capacity}</p>
            </div>
          </div>
        </div>

        {error && (
          <div
            className="flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300"
            role="alert"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div>
          <label htmlFor="add-seats-count" className="label">
            Seats to add
          </label>
          <div className="flex items-center gap-3">
            <input
              id="add-seats-count"
              type="number"
              inputMode="numeric"
              min="1"
              max={MAX_SEATS}
              step="1"
              value={value}
              onChange={(event_) => setValue(event_.target.value)}
              autoFocus
              className="input h-12 w-32 text-center font-display text-xl font-bold"
            />
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setValue(String(preset))}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    Number(value) === preset
                      ? 'border-lime-400/40 bg-lime-400/10 text-lime-200'
                      : 'border-white/10 bg-white/5 text-mist-300 hover:border-white/20 hover:text-mist-100'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-lime-400/20 bg-lime-400/[0.06] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-lime-300">
            After adding
          </p>
          <div className="mt-2 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-mist-400">Available</p>
              <p className="font-display text-2xl font-bold text-mist-50">
                {event.seatsAvailable + previewSeats}
              </p>
            </div>
            <Icon name="arrow-right" className="mb-2 h-4 w-4 text-mist-500" />
            <div className="text-right">
              <p className="text-xs text-mist-400">Capacity</p>
              <p className="font-display text-2xl font-bold text-mist-50">
                {event.capacity + previewSeats}
              </p>
            </div>
          </div>
        </div>

        <p className="flex items-start gap-2 text-xs leading-5 text-mist-500">
          <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-lime-400/70" />
          Added seats become bookable instantly. Refunds remain bounded by total capacity.
        </p>
      </form>
    </Modal>
  );
}
