interface ParamControlProps {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  disabled?: boolean;
}

export function ParamControl({ id, label, unit, min, max, step, value, onChange, hint, disabled }: ParamControlProps) {
  function commit(raw: string) {
    const parsed = Number(raw);
    if (raw.trim() === '' || Number.isNaN(parsed)) return;
    onChange(Math.min(max, Math.max(min, parsed)));
  }

  return (
    <div className="mb-3">
      <div className="flex items-end justify-between gap-2">
        <label className="label" htmlFor={`${id}-number`} style={{ marginBottom: 2 }}>
          {label}
        </label>
        <span className="flex items-center gap-1">
          <input
            id={`${id}-number`}
            type="number"
            className="field mono"
            style={{ width: 74, padding: '2px 5px', textAlign: 'right' }}
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            onChange={(e) => commit(e.target.value)}
          />
          <span className="w-8 text-[11.5px] text-gray">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', accentColor: 'var(--color-green-deep)' }}
      />
      <div className="mono flex justify-between text-[10.5px] text-gray">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
      {hint && <div className="text-[11.5px] text-gray">{hint}</div>}
    </div>
  );
}
