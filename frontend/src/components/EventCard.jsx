import { CategoryBadge } from './Badge';
import { Icon } from './Icons';
import { SeatMeter } from './SeatMeter';
import {
  formatCurrency,
  formatDate,
  formatTime,
  isSoldOut,
  isStarted,
  seatPercent,
  startLabel,
} from '../utils/format';

export function EventCard({ event, onBook }) {
  const date = new Date(event.dateTime);
  const started = isStarted(event.dateTime);
  const soldOut = isSoldOut(event);
  const bookable = !started && !soldOut;
  const percent = seatPercent(event);
  const month = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date);
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date);
  const day = new Intl.DateTimeFormat('en-US', { day: '2-digit' }).format(date);

  return (
    <article
      className={`card ticket-stub group relative flex h-full flex-col overflow-hidden p-5 ${
        bookable ? 'card-hover' : ''
      }`}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.04] to-transparent"
        aria-hidden="true"
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-ink-800 text-center leading-none">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-lime-300">
              {month}
            </span>
            <span className="font-display text-xl font-bold text-mist-50">{day}</span>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist-500">
              {weekday} · {formatTime(event.dateTime)}
            </p>
            <p className="mt-0.5 text-xs font-medium text-mist-400">{startLabel(event.dateTime)}</p>
          </div>
        </div>
        <CategoryBadge category={event.category} />
      </div>

      <div className="relative mt-5 flex-1">
        <h3 className="font-display text-xl font-bold leading-tight text-mist-50 transition group-hover:text-lime-300">
          {event.name}
        </h3>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-mist-400">
          <Icon name="map-pin" className="h-4 w-4 shrink-0 text-mist-500" />
          <span className="truncate">{event.venue}</span>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-mist-500">
          <Icon name="calendar" className="h-4 w-4 shrink-0" />
          {formatDate(event.dateTime, { weekday: undefined })}
        </p>
      </div>

      <div className="mt-5">
        <SeatMeter event={event} />
      </div>

      <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/5 pt-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mist-500">
            From
          </p>
          <p className="font-display text-xl font-bold text-mist-50">
            {formatCurrency(event.ticketPrice)}
          </p>
        </div>

        {bookable ? (
          <button type="button" className="btn-primary min-w-[120px]" onClick={() => onBook(event)}>
            Book tickets
            <Icon name="arrow-right" className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex flex-col items-end gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] ${
                soldOut
                  ? 'border-coral-400/30 bg-coral-400/10 text-coral-300'
                  : 'border-white/10 bg-white/5 text-mist-400'
              }`}
            >
              <Icon name={soldOut ? 'alert' : 'clock'} className="h-3.5 w-3.5" />
              {soldOut ? 'Sold out' : 'Started'}
            </span>
            {percent === 100 && !soldOut && (
              <span className="text-[10px] text-mist-500">Event has begun</span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
