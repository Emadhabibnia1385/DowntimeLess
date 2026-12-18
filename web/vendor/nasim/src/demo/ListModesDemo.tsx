import { useEffect, useState } from 'react';
import {
  Button,
  type DataColumn,
  DataTable,
  ListToolbar,
  Pager,
  StaticTable,
  StatusChip,
} from '..';
import {
  type ListOptions,
  listHref,
  listSearch,
  localList,
  toggleSort,
  useListState,
  useListUrlState,
} from '../list';

// The other ways a list pages: a cursor API (no total), a list that grows, and a list rendered on
// the server whose pager and headers are links. Sample data, a fake API with a delay.
type LogRow = {
  id: string;
  title: string;
  host: string;
  ms: number;
  isUp: boolean;
};

const HOSTS = ['de1', 'nl1', 'tr1', 'fi1'];
const EVENTS: LogRow[] = Array.from({ length: 23 }, (_, index) => ({
  id: `e${index + 1}`,
  title: `رویداد ${new Intl.NumberFormat('fa-IR').format(index + 1)}`,
  host: HOSTS[index % HOSTS.length]!,
  ms: 20 + ((index * 37) % 140),
  isUp: index % 5 !== 3,
}));

const number = new Intl.NumberFormat('fa-IR');

const COLUMNS: DataColumn<LogRow>[] = [
  {
    id: 'title',
    header: 'رویداد',
    isRowHeader: true,
    cell: (row) => row.title,
  },
  {
    id: 'host',
    header: 'سرور',
    cell: (row) => (
      <span dir="ltr" className="font-mono">
        {row.host}
      </span>
    ),
  },
  {
    id: 'state',
    header: 'وضعیت',
    cardSummary: true,
    cell: (row) => (
      <StatusChip
        size="sm"
        tone={row.isUp ? 'success' : 'danger'}
        label={row.isUp ? 'برقرار' : 'قطع'}
      />
    ),
  },
  {
    id: 'note',
    header: 'یادداشت',
    hideOnCard: true,
    cell: (row) => (
      <input
        aria-label={`یادداشت ${row.title}`}
        className="h-8 w-28 rounded-md border border-border bg-surface px-2 text-sm"
      />
    ),
  },
  {
    id: 'open',
    header: 'اقدام',
    isActions: true,
    cell: (row) => (
      <Button size="sm" variant="secondary">
        {`جزئیات ${row.title}`}
      </Button>
    ),
  },
];

const PAGE = 5;

// A cursor API: each page answers its rows and the cursor of the next, newest first.
function fetchAfter(cursor: string | undefined) {
  const start = cursor ? EVENTS.findIndex((row) => row.id === cursor) + 1 : 0;
  const items = EVENTS.slice(start, start + PAGE);
  const next = start + PAGE < EVENTS.length ? items.at(-1)?.id : undefined;
  return new Promise<{ items: LogRow[]; next?: string }>((resolve) =>
    setTimeout(() => resolve({ items, next }), 500),
  );
}

function useCursorPage(cursor: string | undefined) {
  const [answer, setAnswer] = useState<{ items: LogRow[]; next?: string }>();
  const [isFetching, setIsFetching] = useState(true);
  useEffect(() => {
    let live = true;
    setIsFetching(true);
    void fetchAfter(cursor).then((next) => {
      if (!live) return;
      setAnswer(next);
      setIsFetching(false);
    });
    return () => {
      live = false;
    };
  }, [cursor]);
  return { answer, isFetching };
}

export function CursorListDemo() {
  const list = useListState({ paging: 'cursor', pageSize: PAGE });
  const { answer, isFetching } = useCursorPage(list.params.cursor);
  return (
    <DataTable
      ariaLabel="رویدادها با مکان‌نما"
      // One tab stop and the arrows between cells; the other tables keep every control a tab stop.
      keyboardNavigationBehavior="arrow"
      columns={COLUMNS}
      rows={isFetching ? undefined : answer?.items}
      getRowId={(row) => row.id}
      status={isFetching ? 'loading' : 'ready'}
      cards="md"
      pagination={list.paginationProps({ next: answer?.next, isFetching })}
    />
  );
}

export function LoadMoreListDemo() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [next, setNext] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);
  const load = (cursor: string | undefined) => {
    setIsLoading(true);
    void fetchAfter(cursor).then((page) => {
      // A page that arrives twice (Strict Mode runs the first load twice) is added once.
      setRows((all) =>
        all.some((row) => row.id === page.items[0]?.id)
          ? all
          : [...all, ...page.items],
      );
      setNext(page.next);
      setIsLoading(false);
    });
  };
  useEffect(() => load(undefined), []);
  return (
    <DataTable
      ariaLabel="رویدادها، بیشتر با هر بار"
      columns={COLUMNS}
      rows={rows.length ? rows : undefined}
      getRowId={(row) => row.id}
      status={rows.length || !isLoading ? 'ready' : 'loading'}
      cards="md"
      pagination={{
        hasMore: next !== undefined,
        isLoadingMore: isLoading && rows.length > 0,
        onLoadMore: () => load(next),
      }}
    />
  );
}

const LINKED: ListOptions = {
  prefix: 's',
  pageSize: PAGE,
  sort: { column: 'title', direction: 'ascending' },
  sortable: ['title', 'ms'],
  filters: { host: HOSTS },
};

// What a Server Component renders: the params come from the address, every control is a link
// built by listHref, and nothing here needs JavaScript to page, sort or filter.
export function LinkedListDemo() {
  const list = useListUrlState(LINKED);
  const { params } = list;
  const base = listSearch(params, LINKED);
  const href = (change: Parameters<typeof listHref>[1]) =>
    listHref(base, change, LINKED);
  const { rows, total } = localList(EVENTS, params, {
    compare: (a, b, column) =>
      column === 'ms' ? a.ms - b.ms : a.title.localeCompare(b.title, 'fa'),
  });
  const pageCount = Math.max(1, Math.ceil(total / params.size));
  const sortOf = (column: string) =>
    params.sort?.column === column ? params.sort.direction : undefined;
  return (
    <div className="flex flex-col gap-3">
      <ListToolbar label="سرور رویدادها">
        <ListToolbar.Tabs
          label="سرور"
          value={params.filters.host?.[0] ?? 'all'}
          onChange={(id) => list.setFilter('host', id === 'all' ? [] : [id])}
          items={[
            { id: 'all', label: 'همه' },
            ...HOSTS.map((host) => ({ id: host, label: host })),
          ]}
        />
      </ListToolbar>
      <StaticTable
        caption="رویدادها با پیوند"
        columns={[
          {
            header: 'رویداد',
            href: href({ sort: toggleSort(params.sort, 'title') }),
            sort: sortOf('title'),
          },
          'سرور',
          {
            header: 'پینگ',
            href: href({ sort: toggleSort(params.sort, 'ms') }),
            sort: sortOf('ms'),
          },
        ]}
        rows={rows.map((row) => ({
          id: row.id,
          cells: [
            row.title,
            <span key="host" dir="ltr" className="font-mono">
              {row.host}
            </span>,
            `${number.format(row.ms)} میلی‌ثانیه`,
          ],
        }))}
      />
      <Pager
        page={params.page}
        pageCount={pageCount}
        previousHref={href({ page: params.page - 1 })}
        nextHref={href({ page: params.page + 1 })}
      />
    </div>
  );
}
