interface SegmentedProps<T extends string> {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({ options, value, onChange, ariaLabel, disabled }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex border border-line rounded-[2px] overflow-hidden">
      {options.map((opt, index) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className="px-2.5 py-1 text-[11.5px] font-semibold tracking-wide cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: active ? 'var(--color-green-deep)' : '#fff',
              color: active ? '#fff' : 'var(--color-ink-2)',
              borderLeft: index === 0 ? 'none' : '1px solid var(--color-line)'
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
