import { useState } from 'react';
import { Icon } from './Icons';
import { classNames } from '../utils/format';

export const DEFAULT_CATEGORIES = [
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'workshop',
];

function buildChips(value, isAdmin) {
  const chips = [];

  if (value.q?.trim()) {
    chips.push({ key: 'q', label: `“${value.q.trim()}”`, patch: { q: '' } });
  }
  if (value.category) {
    chips.push({ key: 'category', label: value.category, patch: { category: '' } });
  }
  if (value.venue?.trim()) {
    chips.push({ key: 'venue', label: `at ${value.venue.trim()}`, patch: { venue: '' } });
  }
  if (value.from) {
    chips.push({ key: 'from', label: `From ${value.from}`, patch: { from: '' } });
  }
  if (value.to) {
    chips.push({ key: 'to', label: `To ${value.to}`, patch: { to: '' } });
  }
  if (value.minPrice || value.maxPrice) {
    const label =
      value.minPrice && value.maxPrice
        ? `$${value.minPrice} – $${value.maxPrice}`
        : value.minPrice
          ? `From $${value.minPrice}`
          : `Up to $${value.maxPrice}`;
    chips.push({ key: 'price', label, patch: { minPrice: '', maxPrice: '' } });
  }
  if (isAdmin && value.includePast) {
    chips.push({ key: 'includePast', label: 'Past events included', patch: { includePast: false } });
  }

  return chips;
}

export function SearchFilters({ value, onChange, onClear, categories = [], isAdmin = false }) {
  const [expanded, setExpanded] = useState(false);

  const options = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...categories.map((item) => String(item).toLowerCase())]),
  ).sort();

  const chips = buildChips(value, isAdmin);
  const advancedCount = [
    value.category,
    value.venue,
    value.from,
    value.to,
    value.minPrice,
    value.maxPrice,
    isAdmin && value.includePast,
  ].filter(Boolean).length;
  const hasFilters = chips.length > 0;

  const update = (patch) => onChange(patch);

  return (
    <section className="card p-4 sm:p-5" aria-label="Search and filter events">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Icon
            name="search"
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500"
          />
          <input
            type="search"
            value={value.q}
            onChange={(event) => update({ q: event.target.value })}
            placeholder="Search events or venues…"
            aria-label="Search events or venues"
            className="input h-12 pl-11 pr-11 [&::-webkit-search-cancel-button]:hidden"
          />
          {value.q && (
            <button
              type="button"
              onClick={() => update({ q: '' })}
              className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-mist-400 transition hover:bg-white/10 hover:text-mist-100"
              aria-label="Clear search"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className={classNames(
              'btn-secondary h-12 flex-1 lg:flex-none',
              expanded && 'border-lime-400/40 bg-lime-400/10 text-lime-200',
            )}
            aria-expanded={expanded}
            aria-controls="event-filters"
          >
            <Icon name="filter" className="h-4 w-4" />
            Filters
            {advancedCount > 0 && (
              <span className="grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-lime-400 px-1 text-[10px] font-bold text-ink-950">
                {advancedCount}
              </span>
            )}
            <Icon
              name="chevron-down"
              className={classNames('h-4 w-4 transition duration-200', expanded && 'rotate-180')}
            />
          </button>

          {hasFilters && (
            <button type="button" onClick={onClear} className="btn-ghost h-12 shrink-0">
              <Icon name="refresh" className="h-4 w-4" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {hasFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => update(chip.patch)}
              className="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 py-1 pl-3 pr-1.5 text-xs font-medium text-mist-300 transition hover:border-white/20 hover:text-mist-100"
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <span className="grid h-5 w-5 place-items-center rounded-full text-mist-500 transition group-hover:bg-white/10 group-hover:text-mist-100">
                <Icon name="x" className="h-3 w-3" />
              </span>
            </button>
          ))}
        </div>
      )}

      {expanded && (
        <div
          id="event-filters"
          className="mt-4 grid animate-fade-in gap-4 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label className="block">
            <span className="label">Category</span>
            <select
              value={value.category}
              onChange={(event) => update({ category: event.target.value })}
              className="select"
            >
              <option value="">All categories</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="label">Venue</span>
            <input
              type="text"
              value={value.venue}
              onChange={(event) => update({ venue: event.target.value })}
              placeholder="Any venue"
              className="input"
            />
          </label>

          <label className="block">
            <span className="label">From</span>
            <input
              type="date"
              value={value.from}
              onChange={(event) => update({ from: event.target.value })}
              className="input [color-scheme:dark]"
            />
          </label>

          <label className="block">
            <span className="label">To</span>
            <input
              type="date"
              value={value.to}
              onChange={(event) => update({ to: event.target.value })}
              className="input [color-scheme:dark]"
            />
          </label>

          <label className="block">
            <span className="label">Min price</span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-mist-500">
                $
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={value.minPrice}
                onChange={(event) => update({ minPrice: event.target.value })}
                placeholder="0"
                className="input pl-8"
              />
            </div>
          </label>

          <label className="block">
            <span className="label">Max price</span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-mist-500">
                $
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={value.maxPrice}
                onChange={(event) => update({ maxPrice: event.target.value })}
                placeholder="Any"
                className="input pl-8"
              />
            </div>
          </label>

          {isAdmin && (
            <div className="flex items-end sm:col-span-2">
              <div className="flex w-full items-center justify-between gap-4 rounded-xl border border-white/10 bg-ink-900/60 px-4 py-2.5">
                <div>
                  <p className="text-sm font-semibold text-mist-100">Include past events</p>
                  <p className="text-xs text-mist-500">Show events whose start time has passed.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={value.includePast}
                  onClick={() => update({ includePast: !value.includePast })}
                  className={classNames(
                    'relative h-7 w-12 shrink-0 rounded-full border transition',
                    value.includePast
                      ? 'border-lime-400/50 bg-lime-400/30'
                      : 'border-white/15 bg-white/10',
                  )}
                  aria-label="Include past events"
                >
                  <span
                    className={classNames(
                      'absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full shadow transition-all',
                      value.includePast ? 'left-6 bg-lime-300' : 'left-1 bg-mist-400',
                    )}
                  />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
