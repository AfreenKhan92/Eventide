export function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export function formatDate(iso, options = {}) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...options,
  }).format(new Date(iso));
}

export function formatShortDate(iso) {
  return formatDate(iso, { weekday: undefined, year: undefined });
}

export function formatTime(iso) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDateTime(iso) {
  return `${formatDate(iso)} · ${formatTime(iso)}`;
}

export function isStarted(iso) {
  return new Date(iso).getTime() <= Date.now();
}

export function isSoldOut(event) {
  return event.seatsAvailable <= 0;
}

export function startLabel(iso) {
  const delta = new Date(iso).getTime() - Date.now();
  if (delta <= 0) return 'Started';
  const minutes = Math.round(delta / 60000);
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Starts in ${hours} hr${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  if (days < 30) return `Starts in ${days} day${days === 1 ? '' : 's'}`;
  return formatShortDate(iso);
}

export function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function toDateTimeLocal(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function fromDateTimeLocal(value) {
  if (!value) return '';
  return new Date(value).toISOString();
}

export function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

export function totalFor(price, tickets) {
  return (Math.round(Number(price) * 100) * Number(tickets)) / 100;
}

export function seatsSold(event) {
  return Math.max(0, (event.capacity || event.seatsAvailable) - event.seatsAvailable);
}

export function seatPercent(event) {
  if (!event.capacity) return 0;
  return Math.min(100, Math.max(0, Math.round((seatsSold(event) / event.capacity) * 100)));
}
