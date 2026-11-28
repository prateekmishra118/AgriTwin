import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    render(
      <ConfirmDialog open={false} title="Confirm" confirmLabel="GO" onConfirm={() => {}} onCancel={() => {}}>
        body
      </ConfirmDialog>
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('calls onConfirm and onCancel from the respective buttons', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="Start irrigation" confirmLabel="START IRRIGATION" onConfirm={onConfirm} onCancel={onCancel}>
        Start irrigation for Plot B?
      </ConfirmDialog>
    );
    expect(screen.getByRole('dialog', { name: 'Start irrigation' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('START IRRIGATION'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('CANCEL'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('cancels on Escape unless an action is in progress, and disables buttons while busy', () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog open title="T" confirmLabel="OK" onConfirm={() => {}} onCancel={onCancel}>
        x
      </ConfirmDialog>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog open busy title="T" confirmLabel="OK" onConfirm={() => {}} onCancel={onCancel}>
        x
      </ConfirmDialog>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByText('WORKING…')).toBeDisabled();
  });
});
