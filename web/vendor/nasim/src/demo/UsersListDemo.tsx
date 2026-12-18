import { useEffect, useState } from 'react';
import {
  ActionBar,
  Button,
  type DataColumn,
  DataTable,
  type RowSelection,
  FilterChips,
  ListToolbar,
  RowActions,
  StatCard,
  StatusChip,
  type StatusTone,
} from '..';
import { CheckIcon, CopyIcon, DangerIcon } from '../icons';
import { type ListOptions, useListUrlState, useLocalList } from '../list';

// A list the way an admin panel makes it: the toolbar, a table that chooses, orders and opens rows,
// the bar for a bulk selection and the kebab of a row, all on sample data held in this file. Its
// search, filters, sort and page live in the address (`u.` names): reload, Back and a shared link
// bring them back.
type Status = 'active' | 'expired' | 'disabled';

type User = {
  id: string;
  name: string;
  server: string;
  protocol: string;
  status: Status;
  usedGb: number;
  totalGb: number;
  daysLeft: number;
};

const USERS: User[] = [
  ['sara', 'de1', 'vless', 'active', 12.4, 50, 21],
  ['reza', 'nl1', 'vmess', 'active', 48.9, 50, 3],
  ['mina', 'tr1', 'trojan', 'expired', 30, 30, 0],
  ['ali', 'de1', 'vless', 'active', 5.1, 100, 58],
  ['negar', 'fi1', 'vless', 'disabled', 0, 20, 12],
  ['kian', 'nl1', 'vmess', 'active', 77.3, 200, 90],
  ['parisa', 'tr1', 'vless', 'active', 19.6, 40, 9],
  ['omid', 'de1', 'trojan', 'expired', 10, 10, 0],
  ['yasaman', 'fi1', 'vmess', 'active', 2.2, 25, 30],
  ['hossein', 'nl1', 'vless', 'active', 64, 100, 14],
  ['tara', 'de1', 'vless', 'disabled', 8.8, 50, 40],
  ['arman', 'tr1', 'vmess', 'active', 41.5, 60, 6],
  ['ghazal', 'fi1', 'trojan', 'active', 15.3, 30, 18],
  ['sina', 'nl1', 'vless', 'expired', 50, 50, 0],
  ['donya', 'de1', 'vmess', 'active', 33.7, 80, 27],
  ['babak', 'tr1', 'vless', 'active', 90.1, 150, 45],
  ['elham', 'fi1', 'vless', 'active', 7.4, 20, 2],
  ['farhad', 'nl1', 'trojan', 'disabled', 0, 40, 33],
  ['hasti', 'de1', 'vless', 'active', 26.2, 60, 11],
  ['iman', 'tr1', 'vmess', 'active', 58.8, 100, 70],
  ['jila', 'fi1', 'vless', 'expired', 20, 20, 0],
  ['kaveh', 'nl1', 'vmess', 'active', 3.3, 15, 5],
  ['leila', 'de1', 'vless', 'active', 71.9, 120, 36],
  ['majid', 'tr1', 'trojan', 'active', 44.4, 90, 23],
].map(([name, server, protocol, status, usedGb, totalGb, daysLeft]) => ({
  id: String(name),
  name: String(name),
  server: String(server),
  protocol: String(protocol),
  status: status as Status,
  usedGb: Number(usedGb),
  totalGb: Number(totalGb),
  daysLeft: Number(daysLeft),
}));

const STATUS_WORDS: Record<Status, { label: string; tone: StatusTone }> = {
  active: { label: 'فعال', tone: 'success' },
  expired: { label: 'منقضی', tone: 'neutral' },
  disabled: { label: 'غیرفعال', tone: 'danger' },
};

const SERVERS = [
  { id: 'de1', label: 'آلمان ۱' },
  { id: 'nl1', label: 'هلند ۱' },
  { id: 'tr1', label: 'ترکیه ۱' },
  { id: 'fi1', label: 'فنلاند ۱' },
];

const REGIONS = [
  {
    id: 'europe',
    label: 'اروپا',
    options: SERVERS.filter((item) => item.id !== 'tr1'),
  },
  {
    id: 'asia',
    label: 'آسیا',
    options: SERVERS.filter((item) => item.id === 'tr1'),
  },
];

const PROTOCOLS = [
  { id: 'vless', label: 'VLESS' },
  { id: 'vmess', label: 'VMess' },
  { id: 'trojan', label: 'Trojan' },
];

const SORTABLE = [
  { id: 'name', label: 'نام کاربری' },
  { id: 'usedGb', label: 'مصرف' },
  { id: 'daysLeft', label: 'روز باقی‌مانده' },
];

const ALL_COLUMNS = [
  { id: 'name', label: 'کاربر' },
  { id: 'server', label: 'سرور' },
  { id: 'status', label: 'وضعیت' },
  { id: 'usedGb', label: 'مصرف' },
  { id: 'daysLeft', label: 'روز باقی‌مانده' },
];

// Every state a list can be in, to switch to by hand: the gallery has no server to fail.
type Shape = 'ready' | 'firstLoad' | 'firstError' | 'noData' | 'noResults';

const SHAPES = [
  { value: 'ready', label: 'عادی' },
  { value: 'refreshFailed', label: 'به‌روزرسانی ناموفق' },
  { value: 'noResults', label: 'بدون نتیجه' },
  { value: 'noData', label: 'بدون داده' },
  { value: 'firstLoad', label: 'بارگذاری اول' },
  { value: 'firstError', label: 'خطای بارگذاری اول' },
];

const number = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });

const LIST: ListOptions = {
  prefix: 'u',
  pageSize: 5,
  pageSizes: [5, 10, 20],
  sort: { column: 'usedGb', direction: 'descending' },
  sortable: SORTABLE.map((item) => item.id),
  filters: {
    status: ['active', 'expired', 'disabled'],
    server: SERVERS.map((item) => item.id),
    protocol: PROTOCOLS.map((item) => item.id),
  },
};

const searchText = (user: User) => user.name;

export function UsersListDemo() {
  const list = useListUrlState(LIST);
  const status = list.choiceProps('status');
  const [shown, setShown] = useState(ALL_COLUMNS.map((column) => column.id));
  const [selected, setSelected] = useState<RowSelection>(new Set());
  const [opened, setOpened] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState(0);
  // Set after hydration: the server's clock and the browser's would draw two different times.
  const [updatedAt, setUpdatedAt] = useState<number>();
  useEffect(() => setUpdatedAt(Date.now()), []);
  const [shape, setShape] = useState<Shape>('ready');
  const [refreshFails, setRefreshFails] = useState(false);
  const [seconds, setSeconds] = useState(30);

  // A request that takes a moment, and fails while «به‌روزرسانی ناموفق» is chosen.
  const refresh = () =>
    new Promise<void>((resolve) => {
      setIsRefreshing(true);
      setTimeout(() => {
        setIsRefreshing(false);
        setRefreshedAt((count) => count + 1);
        if (!refreshFails) setUpdatedAt(Date.now());
        resolve();
      }, 800);
    });

  const counts = (key: Status) =>
    USERS.filter((user) => user.status === key).length;
  const { rows, total } = useLocalList(USERS, list.params, { searchText });

  const columns: DataColumn<User>[] = [
    {
      id: 'name',
      header: 'کاربر',
      isRowHeader: true,
      allowsSorting: true,
      dir: 'ltr',
      cell: (user) => user.name,
    },
    {
      id: 'server',
      header: 'سرور',
      cell: (user) =>
        SERVERS.find((item) => item.id === user.server)?.label ?? user.server,
    },
    {
      id: 'status',
      header: 'وضعیت',
      cardSummary: true,
      cell: (user) => (
        <StatusChip
          size="sm"
          tone={STATUS_WORDS[user.status].tone}
          label={STATUS_WORDS[user.status].label}
        />
      ),
    },
    {
      id: 'usedGb',
      header: 'مصرف',
      align: 'end',
      allowsSorting: true,
      cardSummary: true,
      cell: (user) => (
        <span className="tabular-nums">
          {number.format(user.usedGb)} از {number.format(user.totalGb)} گیگ
        </span>
      ),
    },
    {
      id: 'daysLeft',
      header: 'روز باقی‌مانده',
      align: 'end',
      allowsSorting: true,
      cell: (user) => (
        <span className="tabular-nums">{number.format(user.daysLeft)}</span>
      ),
    },
    {
      id: 'actions',
      header: 'اقدام‌ها',
      isActions: true,
      cell: (user) => (
        <RowActions
          label={`اقدام‌های ${user.name}`}
          items={[
            { id: 'copy', label: 'کپی اشتراک', icon: <CopyIcon /> },
            { id: 'renew', label: 'تمدید', icon: <CheckIcon /> },
            {
              id: 'delete',
              label: 'حذف',
              icon: <DangerIcon />,
              tone: 'danger',
            },
          ]}
          onAction={(id) => setOpened(`${id}: ${user.name}`)}
        />
      ),
    },
  ];

  const chosenCount = selected === 'all' ? total : selected.size;
  const tableStatus =
    shape === 'firstLoad'
      ? 'loading'
      : shape === 'firstError' || refreshFails
        ? 'error'
        : 'ready';
  const tableRows =
    shape === 'firstLoad' || shape === 'firstError'
      ? undefined
      : shape === 'noData'
        ? []
        : rows;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-3">
        <p className="text-sm text-muted">حالت فهرست در این نمونه</p>
        <FilterChips
          label="حالت فهرست"
          value={refreshFails ? 'refreshFailed' : shape}
          onChange={(next) => {
            setRefreshFails(next === 'refreshFailed');
            setShape(next === 'refreshFailed' ? 'ready' : (next as Shape));
            // only «بدون نتیجه» searches for nothing; any other state starts from an empty box
            list.setQuery(next === 'noResults' ? 'zzz' : '');
          }}
          options={SHAPES}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              setIsRefreshing(true);
              setTimeout(() => setIsRefreshing(false), 3000);
            }}
          >
            سه ثانیه به‌روزرسانی
          </Button>
          <ListToolbar label="حالت‌های دکمهٔ به‌روزرسانی">
            <ListToolbar.Refresh label="فقط با دست" onRefresh={refresh} />
            <ListToolbar.Refresh
              label="خودکار، هر ۱۵ ثانیه"
              onRefresh={refresh}
              updatedAt={updatedAt}
              interval={15}
            />
          </ListToolbar>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['active', 'expired', 'disabled'] as const).map((key) => (
          <StatCard
            key={key}
            label={STATUS_WORDS[key].label}
            value={number.format(counts(key))}
            isSelected={status.value === key}
            onPress={() => status.onChange(status.value === key ? 'all' : key)}
          />
        ))}
      </div>
      <ListToolbar label="فیلتر کاربران">
        <ListToolbar.Search
          label="جست‌وجوی کاربر"
          placeholder="جست‌وجوی نام کاربری"
          {...list.searchProps}
        />
        <ListToolbar.Tabs
          label="وضعیت کاربر"
          {...status}
          items={[
            { id: 'all', label: 'همه', count: USERS.length },
            { id: 'active', label: 'فعال', count: counts('active') },
            { id: 'expired', label: 'منقضی', count: counts('expired') },
            { id: 'disabled', label: 'غیرفعال', count: counts('disabled') },
          ]}
        />
        <ListToolbar.Filters
          onClearAll={list.clearFilters}
          groups={[
            {
              // chosen from the stat cards above, so it is not listed in the panel
              id: 'status',
              label: 'وضعیت',
              isExternal: true,
              options: (['active', 'expired', 'disabled'] as const).map(
                (key) => ({ id: key, label: STATUS_WORDS[key].label }),
              ),
              ...list.filterProps('status'),
            },
            {
              id: 'server',
              label: 'سرور',
              sections: REGIONS,
              ...list.filterProps('server'),
            },
            {
              id: 'protocol',
              label: 'پروتکل',
              options: PROTOCOLS,
              ...list.filterProps('protocol'),
            },
          ]}
        />
        <ListToolbar.Sort columns={columns} {...list.sortProps} />
        <ListToolbar.Columns
          options={ALL_COLUMNS}
          value={shown}
          onChange={setShown}
        />
        <ListToolbar.Refresh
          interval={seconds}
          onIntervalChange={setSeconds}
          onRefresh={refresh}
          isRefreshing={isRefreshing}
          updatedAt={updatedAt}
        />
        <ListToolbar.Actions>
          <Button>کاربر جدید</Button>
        </ListToolbar.Actions>
      </ListToolbar>
      <DataTable
        ariaLabel="کاربران"
        columns={columns.filter(
          (column) => column.isActions || shown.includes(column.id),
        )}
        rows={tableRows}
        getRowId={(user) => user.id}
        status={tableStatus}
        isRefreshing={isRefreshing}
        onRetry={() => {
          setRefreshFails(false);
          setShape('ready');
          void refresh();
        }}
        cards="md"
        maxHeight="32rem"
        emptyTitle="کاربری پیدا نشد"
        empty="فیلترها را تغییر دهید یا کاربر جدید بسازید."
        {...list.tableProps}
        selectedKeys={selected}
        onSelectionChange={setSelected}
        onSelectAllMatching={() => setSelected('all')}
        maxSelected={50}
        onRowAction={(id) => setOpened(`جزئیات: ${id}`)}
        pagination={list.paginationProps({ total })}
      />
      <p className="text-sm text-muted" aria-live="polite">
        {opened
          ? `آخرین اقدام: ${opened}`
          : `به‌روزرسانی‌ها: ${number.format(refreshedAt)}`}
      </p>
      <ActionBar
        count={chosenCount}
        label={`${number.format(chosenCount)} کاربر انتخاب شد`}
        onClear={() => setSelected(new Set())}
        showLabels
      >
        <ActionBar.Action
          label="تمدید"
          icon={<CheckIcon />}
          onPress={() => setOpened(`تمدید ${number.format(chosenCount)} کاربر`)}
        />
        <ActionBar.Action
          label="حذف"
          icon={<DangerIcon />}
          tone="danger"
          onPress={() => setOpened(`حذف ${number.format(chosenCount)} کاربر`)}
        />
      </ActionBar>
    </div>
  );
}
