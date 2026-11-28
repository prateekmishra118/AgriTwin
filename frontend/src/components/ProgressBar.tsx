interface ProgressBarProps {
  value: number;
  min?: number;
  max?: number;
  tone?: 'green' | 'amber' | 'red' | 'blue';
  height?: number;
}

const TONES = {
  green: 'var(--color-green)',
  amber: 'var(--color-amber)',
  red: 'var(--color-red)',
  blue: 'var(--color-blue)'
};

export function ProgressBar({ value, min, max, tone = 'green', height = 6 }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ position: 'relative', height, background: 'var(--color-gray-bg)', borderRadius: 1 }}
    >
      {min !== undefined && max !== undefined && (
        <div
          style={{
            position: 'absolute',
            left: `${min}%`,
            width: `${Math.max(0, max - min)}%`,
            top: 0,
            bottom: 0,
            background: 'var(--color-green-bg)',
            borderLeft: '1px solid var(--color-green-muted)',
            borderRight: '1px solid var(--color-green-muted)'
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${clamped}%`,
          background: TONES[tone],
          opacity: min !== undefined ? 0.85 : 1,
          transition: 'width 0.6s ease'
        }}
      />
    </div>
  );
}
