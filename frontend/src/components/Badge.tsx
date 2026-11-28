import type { BadgeStyle } from '@/utils/status';

interface BadgeProps {
  style: BadgeStyle;
  dot?: boolean;
  className?: string;
}

export function Badge({ style, dot = false, className = '' }: BadgeProps) {
  return (
    <span className={`badge ${style.className} ${className}`}>
      {dot && <span className="dot" />}
      {style.label}
    </span>
  );
}
