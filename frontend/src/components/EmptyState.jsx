import { Icon } from './Icons';

export function EmptyState({ icon = 'sparkles', title, description, action }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/5 text-lime-300">
        <Icon name={icon} className="h-7 w-7" />
      </span>
      <h3 className="mt-5 font-display text-xl font-bold text-mist-50">{title}</h3>
      {description && <p className="mt-2 max-w-md text-sm leading-6 text-mist-400">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
