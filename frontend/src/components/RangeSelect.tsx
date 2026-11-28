import type { RangeValue } from '@/types/api';
import { Segmented } from './Segmented';

const OPTIONS: Array<{ value: RangeValue; label: string }> = [
  { value: '1h', label: '1H' },
  { value: '6h', label: '6H' },
  { value: '24h', label: '24H' },
  { value: '7d', label: '7D' }
];

export function RangeSelect({ value, onChange }: { value: RangeValue; onChange: (value: RangeValue) => void }) {
  return <Segmented options={OPTIONS} value={value} onChange={onChange} ariaLabel="Time range" />;
}
