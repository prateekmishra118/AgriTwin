import { useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { EmptyState } from './Feedback';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  width?: string;
}

export interface ServerMode {
  sortKey: string;
  sortDir: 'asc' | 'desc';
  onSortChange: (key: string, dir: 'asc' | 'desc') => void;
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  selectedKey?: string | null;
  onSelect?: (row: T) => void;
  pageSize?: number;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  emptyMessage?: string;
  server?: ServerMode;
  label?: string;
}

function compareValues(a: string | number | null, b: string | number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  pageSize = 15,
  initialSort,
  searchText,
  searchPlaceholder = 'Search…',
  toolbar,
  emptyMessage = 'No records match the current filters.',
  server,
  label = 'Data table'
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initialSort ?? null);
  const [clientPage, setClientPage] = useState(1);

  const processed = useMemo(() => {
    if (server) return rows;
    let result = rows;
    const term = search.trim().toLowerCase();
    if (term && searchText) result = result.filter((row) => searchText(row).toLowerCase().includes(term));
    if (sort) {
      const column = columns.find((c) => c.key === sort.key);
      if (column?.sortValue) {
        const get = column.sortValue;
        const factor = sort.dir === 'asc' ? 1 : -1;
        result = [...result].sort((a, b) => factor * compareValues(get(a), get(b)));
      }
    }
    return result;
  }, [rows, search, sort, columns, searchText, server]);

  const total = server ? server.total : processed.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = server ? server.page : Math.min(clientPage, pageCount);
  const visible = server ? processed : processed.slice((page - 1) * pageSize, page * pageSize);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  const activeSortKey = server ? server.sortKey : sort?.key;
  const activeSortDir = server ? server.sortDir : sort?.dir;

  function toggleSort(column: Column<T>) {
    const sortable = server ? column.sortable : column.sortValue !== undefined;
    if (!sortable) return;
    const nextDir = activeSortKey === column.key && activeSortDir === 'asc' ? 'desc' : 'asc';
    if (server) server.onSortChange(column.key, nextDir);
    else {
      setSort({ key: column.key, dir: nextDir });
      setClientPage(1);
    }
  }

  function goTo(next: number) {
    const clamped = Math.max(1, Math.min(pageCount, next));
    if (server) server.onPageChange(clamped);
    else setClientPage(clamped);
  }

  function onRowKey(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (!onSelect) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(row);
    }
  }

  return (
    <div>
      {(searchText || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2">
          {searchText && !server && (
            <input
              type="search"
              className="field"
              style={{ maxWidth: 220 }}
              placeholder={searchPlaceholder}
              aria-label="Search table"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setClientPage(1);
              }}
            />
          )}
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="tbl" aria-label={label}>
          <thead>
            <tr>
              {columns.map((c) => {
                const sortable = server ? c.sortable : c.sortValue !== undefined;
                const active = activeSortKey === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    style={{ textAlign: c.align ?? 'left', width: c.width, cursor: sortable ? 'pointer' : 'default' }}
                    aria-sort={active ? (activeSortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                    onClick={() => toggleSort(c)}
                  >
                    {c.header}
                    {sortable && <span aria-hidden="true">{active ? (activeSortDir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const key = rowKey(row);
              const selected = selectedKey === key;
              return (
                <tr
                  key={key}
                  className={`${selected ? 'selected' : ''} ${onSelect ? 'clickable' : ''}`}
                  aria-selected={onSelect ? selected : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  onClick={() => onSelect?.(row)}
                  onKeyDown={(e) => onRowKey(e, row)}
                >
                  {columns.map((c) => (
                    <td key={c.key} style={{ textAlign: c.align ?? 'left' }}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && <EmptyState title={emptyMessage} />}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-3 py-1.5 text-[11.5px] text-gray">
          <span>
            Showing {from}–{to} of {total}
          </span>
          {pageCount > 1 && (
            <span className="flex items-center gap-2">
              <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                ‹ PREV
              </button>
              <span className="mono">
                {page} / {pageCount}
              </span>
              <button type="button" className="btn btn-sm" disabled={page >= pageCount} onClick={() => goTo(page + 1)}>
                NEXT ›
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
