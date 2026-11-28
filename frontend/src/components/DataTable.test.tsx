import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DataTable } from './DataTable';
import type { Column } from './DataTable';

interface Row {
  id: string;
  name: string;
  value: number;
}

const rows: Row[] = [
  { id: '1', name: 'Charlie', value: 30 },
  { id: '2', name: 'Alpha', value: 10 },
  { id: '3', name: 'Bravo', value: 20 }
];

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', render: (r) => r.name, sortValue: (r) => r.name },
  { key: 'value', header: 'Value', render: (r) => String(r.value), sortValue: (r) => r.value }
];

function bodyNames(): string[] {
  const body = document.querySelector('tbody') as HTMLElement;
  return within(body)
    .getAllByRole('row')
    .map((row) => row.querySelector('td')?.textContent ?? '');
}

describe('DataTable (client mode)', () => {
  it('renders all rows', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />);
    expect(bodyNames()).toEqual(['Charlie', 'Alpha', 'Bravo']);
  });

  it('sorts ascending then descending when a header is clicked', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />);
    fireEvent.click(screen.getByText(/^Value/));
    expect(bodyNames()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    fireEvent.click(screen.getByText(/^Value/));
    expect(bodyNames()).toEqual(['Charlie', 'Bravo', 'Alpha']);
  });

  it('marks the active sort column for assistive technology', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} initialSort={{ key: 'name', dir: 'asc' }} />);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(bodyNames()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('filters rows with the search box', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} searchText={(r) => r.name} />);
    fireEvent.change(screen.getByLabelText('Search table'), { target: { value: 'bra' } });
    expect(bodyNames()).toEqual(['Bravo']);
    fireEvent.change(screen.getByLabelText('Search table'), { target: { value: 'zzz' } });
    expect(screen.getByText('No records match the current filters.')).toBeInTheDocument();
  });

  it('paginates and shows the visible range', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} pageSize={2} initialSort={{ key: 'name', dir: 'asc' }} />);
    expect(bodyNames()).toEqual(['Alpha', 'Bravo']);
    expect(screen.getByText('Showing 1–2 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/NEXT/));
    expect(bodyNames()).toEqual(['Charlie']);
    expect(screen.getByText('Showing 3–3 of 3')).toBeInTheDocument();
  });

  it('calls onSelect on click and keyboard activation, and highlights the selected row', () => {
    const onSelect = vi.fn();
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onSelect={onSelect} selectedKey="2" />);
    const bodyRows = within(document.querySelector('tbody') as HTMLElement).getAllByRole('row');
    fireEvent.click(bodyRows[0]);
    expect(onSelect).toHaveBeenCalledWith(rows[0]);
    fireEvent.keyDown(bodyRows[2], { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(rows[2]);
    expect(bodyRows[1]).toHaveClass('selected');
  });
});

describe('DataTable (server mode)', () => {
  it('delegates sorting and paging to the caller without reordering rows itself', () => {
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    const serverColumns: Column<Row>[] = [{ key: 'name', header: 'Name', sortable: true, render: (r) => r.name }];
    render(
      <DataTable
        columns={serverColumns}
        rows={rows}
        rowKey={(r) => r.id}
        pageSize={3}
        server={{ sortKey: 'name', sortDir: 'asc', onSortChange, page: 1, total: 9, onPageChange }}
      />
    );
    expect(bodyNames()).toEqual(['Charlie', 'Alpha', 'Bravo']);
    fireEvent.click(screen.getByText(/^Name/));
    expect(onSortChange).toHaveBeenCalledWith('name', 'desc');
    fireEvent.click(screen.getByText(/NEXT/));
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(screen.getByText('Showing 1–3 of 9')).toBeInTheDocument();
  });
});
