import { useState } from 'react';
import { Icon } from './Icons';

export function PasswordField({
  id,
  label = 'Password',
  value,
  onChange,
  autoComplete = 'current-password',
  placeholder = '••••••••',
  hint,
  autoFocus = false,
  disabled = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className="input pr-12"
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-mist-400 transition hover:bg-white/5 hover:text-mist-100"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          tabIndex={-1}
        >
          <Icon name={visible ? 'eye-off' : 'eye'} className="h-4 w-4" />
        </button>
      </div>
      {hint && <p className="mt-1.5 text-xs leading-5 text-mist-500">{hint}</p>}
    </div>
  );
}
