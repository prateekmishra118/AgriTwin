import { useContext } from 'react';
import { TwinContext } from '@/context/TwinContext';

export function useTwin() {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error('useTwin must be used within a TwinProvider.');
  return ctx;
}
