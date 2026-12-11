import { classNames } from '../utils/format';

const categoryStyles = {
  concert: 'border-lime-400/25 bg-lime-400/10 text-lime-300',
  conference: 'border-aqua-400/25 bg-aqua-400/10 text-aqua-300',
  sports: 'border-coral-400/25 bg-coral-400/10 text-coral-300',
  theatre: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  comedy: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  workshop: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
};

export function CategoryBadge({ category }) {
  const style = categoryStyles[category] || 'border-white/10 bg-white/5 text-mist-300';
  return (
    <span
      className={classNames(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em]',
        style,
      )}
    >
      {category}
    </span>
  );
}

export function StatusBadge({ status }) {
  const confirmed = status === 'confirmed';
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]',
        confirmed
          ? 'border-lime-400/25 bg-lime-400/10 text-lime-300'
          : 'border-white/10 bg-white/5 text-mist-400',
      )}
    >
      <span
        className={classNames(
          'h-1.5 w-1.5 rounded-full',
          confirmed ? 'bg-lime-400' : 'bg-mist-500',
        )}
      />
      {status}
    </span>
  );
}
