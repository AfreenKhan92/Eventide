import { useState } from 'react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fromDateTimeLocal, toDateTimeLocal } from '../utils/format';
import { DEFAULT_CATEGORIES } from './SearchFilters';
import { Icon } from './Icons';
import { Modal } from './Modal';

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const MAX_PRICE = 1_000_000;
const MAX_SEATS = 1_000_000;

function initialForm(event) {
  return {
    eventCode: event?.eventCode ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? 'concert',
    dateTime: event ? toDateTimeLocal(event.dateTime) : '',
    ticketPrice: event ? String(event.ticketPrice) : '',
    seatsAvailable: event ? String(event.seatsAvailable) : '',
  };
}

function validate(form) {
  const code = form.eventCode.trim();
  if (code.length < 3 || code.length > 40 || !CODE_PATTERN.test(code)) {
    return 'Event code must be 3–40 characters using letters, numbers, hyphens or underscores.';
  }
  if (form.name.trim().length < 2) return 'Event name must be at least 2 characters.';
  if (form.venue.trim().length < 2) return 'Venue must be at least 2 characters.';
  if (form.category.trim().length < 2) return 'Category must be at least 2 characters.';
  if (!form.dateTime || Number.isNaN(new Date(form.dateTime).getTime())) {
    return 'Choose a valid date and time.';
  }

  const price = Number(form.ticketPrice);
  if (form.ticketPrice === '' || !Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
    return `Ticket price must be between 0 and ${MAX_PRICE.toLocaleString()}.`;
  }
  if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) {
    return 'Ticket price cannot have more than two decimal places.';
  }

  const seats = Number(form.seatsAvailable);
  if (
    form.seatsAvailable === '' ||
    !Number.isInteger(seats) ||
    seats < 0 ||
    seats > MAX_SEATS
  ) {
    return 'Available seats must be a whole number between 0 and 1,000,000.';
  }

  return null;
}

function buildUpdatePatch(form, event) {
  const patch = {};
  const code = form.eventCode.trim().toUpperCase();
  const name = form.name.trim();
  const venue = form.venue.trim();
  const category = form.category.trim().toLowerCase();
  const price = Number(form.ticketPrice);
  const seats = Number(form.seatsAvailable);
  const dateTimeChanged = form.dateTime !== toDateTimeLocal(event.dateTime);

  if (code !== event.eventCode) patch.eventCode = code;
  if (name !== event.name) patch.name = name;
  if (venue !== event.venue) patch.venue = venue;
  if (category !== event.category) patch.category = category;
  if (dateTimeChanged) patch.dateTime = fromDateTimeLocal(form.dateTime);
  if (Math.round(price * 100) !== Math.round(Number(event.ticketPrice) * 100)) {
    patch.ticketPrice = price;
  }
  if (seats !== event.seatsAvailable) patch.seatsAvailable = seats;

  return patch;
}

export function EventFormModal({ event, onClose, onSaved }) {
  const isEdit = Boolean(event);
  const { token } = useAuth();
  const { push } = useToast();
  const [form, setForm] = useState(() => initialForm(event));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) return;

    const message = validate(form);
    if (message) {
      setError(message);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (isEdit) {
        const patch = buildUpdatePatch(form, event);
        if (Object.keys(patch).length === 0) {
          push('No changes to save.', 'info');
          setSubmitting(false);
          return;
        }
        const saved = await api.events.update(event.id, patch, token);
        push('Event updated.', 'success');
        onSaved(saved);
      } else {
        const created = await api.events.create(
          {
            eventCode: form.eventCode.trim().toUpperCase(),
            name: form.name.trim(),
            venue: form.venue.trim(),
            category: form.category.trim().toLowerCase(),
            dateTime: fromDateTimeLocal(form.dateTime),
            ticketPrice: Number(form.ticketPrice),
            seatsAvailable: Number(form.seatsAvailable),
          },
          token,
        );
        push('Event created and published.', 'success');
        onSaved(created);
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={submitting ? undefined : onClose}
      title={isEdit ? 'Edit event' : 'Create an event'}
      description={
        isEdit
          ? 'Changes are applied immediately. Leave a field untouched to keep its current value.'
          : 'Set the details below. The event becomes bookable as soon as it is saved.'
      }
      size="lg"
      closeOnBackdrop={!submitting}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="hidden text-xs text-mist-500 sm:block">
            {isEdit ? event.eventCode : 'New event'}
          </p>
          <div className="flex gap-2 sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              form="event-form"
              className="btn-primary"
              disabled={submitting}
            >
              {submitting ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" />
              ) : (
                <Icon name={isEdit ? 'check' : 'plus'} className="h-4 w-4" />
              )}
              {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </div>
      }
    >
      <form id="event-form" onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div
            className="flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300"
            role="alert"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-1">
            <span className="label">Event code</span>
            <input
              type="text"
              value={form.eventCode}
              onChange={(event_) => set({ eventCode: event_.target.value.toUpperCase() })}
              placeholder="SUMMER-JAZZ-24"
              maxLength={40}
              autoFocus
              className="input font-mono uppercase tracking-wide"
            />
            <p className="mt-1.5 text-xs text-mist-500">
              Letters, numbers, hyphens and underscores. Shown on tickets.
            </p>
          </label>

          <label className="block sm:col-span-1">
            <span className="label">Category</span>
            <input
              type="text"
              list="event-category-options"
              value={form.category}
              onChange={(event_) => set({ category: event_.target.value })}
              placeholder="concert"
              maxLength={40}
              className="input"
            />
            <datalist id="event-category-options">
              {DEFAULT_CATEGORIES.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>

          <label className="block sm:col-span-2">
            <span className="label">Event name</span>
            <input
              type="text"
              value={form.name}
              onChange={(event_) => set({ name: event_.target.value })}
              placeholder="Midnight Jazz on the Rooftop"
              maxLength={120}
              className="input"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="label">Venue</span>
            <input
              type="text"
              value={form.venue}
              onChange={(event_) => set({ venue: event_.target.value })}
              placeholder="The Skyline Terrace, Chicago"
              maxLength={200}
              className="input"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="label">Date and time</span>
            <input
              type="datetime-local"
              value={form.dateTime}
              onChange={(event_) => set({ dateTime: event_.target.value })}
              className="input [color-scheme:dark]"
            />
            <p className="mt-1.5 text-xs text-mist-500">
              Interpreted in your local timezone. Past events can be saved but cannot be booked.
            </p>
          </label>

          <label className="block">
            <span className="label">Ticket price (USD)</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              max={MAX_PRICE}
              step="0.01"
              value={form.ticketPrice}
              onChange={(event_) => set({ ticketPrice: event_.target.value })}
              placeholder="49.00"
              className="input"
            />
          </label>

          <label className="block">
            <span className="label">
              {isEdit ? 'Seats currently available' : 'Seats available'}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_SEATS}
              step="1"
              value={form.seatsAvailable}
              onChange={(event_) => set({ seatsAvailable: event_.target.value })}
              placeholder="120"
              className="input"
            />
          </label>
        </div>

        {isEdit && (
          <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-mist-400">
            <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-lime-400/80" />
            <span>
              Available seats is live inventory. Saving a new value re-derives total capacity from
              confirmed bookings, so refunds can never exceed the seats that exist.
            </span>
          </div>
        )}
      </form>
    </Modal>
  );
}
