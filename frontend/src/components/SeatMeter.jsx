import { classNames, seatPercent, seatsSold } from '../utils/format';

export function SeatMeter({ event, compact = false }) {
  const percent = seatPercent(event);
  const sold = seatsSold(event);
  const tone =
    event.seatsAvailable === 0
      ? 'bg-coral-400'
      : percent >= 85
        ? 'bg-amber-400'
        : 'bg-lime-400';

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.12em]">
        <span className="text-mist-400">
          {event.seatsAvailable === 0 ? 'Sold out' : `${event.seatsAvailable} seats left`}
        </span>
        {!compact && (
          <span className="text-mist-500">
            {sold}/{event.capacity || event.seatsAvailable}
          </span>
        )}
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`${percent}% of seats sold`}
      >
        <div
          className={classNames('h-full rounded-full transition-all duration-500', tone)}
          style={{ width: `${Math.max(percent, event.seatsAvailable === 0 ? 100 : 2)}%` }}
        />
      </div>
    </div>
  );
}
