import { useState } from 'react';
import {
  AccountMenu,
  AppShell,
  Breadcrumbs,
  Button,
  NavTabs,
  Notice,
  PageHeader,
  ThemeToggle,
  toast,
} from '..';
import { FilterIcon, InfoIcon, MenuIcon } from '../icons';

// The frame as an app draws it: groups, a count on the door that has work waiting, the trail in the
// bar, the person's menu in the sidebar's foot (the phone's menu shows it too).
const NAV = [
  {
    id: 'daily',
    label: 'کار روزانه',
    items: [
      { href: '#dashboard', label: 'داشبورد' },
      { href: '#review', label: 'درخواست‌های نیازمند بررسی', badge: 3 },
    ],
  },
  {
    id: 'sales',
    label: 'کاربران و فروش',
    items: [
      { href: '#users', label: 'خدمات کاربران' },
      {
        href: '#reports',
        label: 'گزارشات',
        // pages of its own: the entry opens them in place, and in a menu from the rail
        items: [
          { href: '#reports-sales', label: 'فروش' },
          { href: '#reports-products', label: 'به تفکیک محصول' },
        ],
      },
    ],
  },
  {
    id: 'system',
    label: 'سیستم',
    items: [{ href: '#settings', label: 'تنظیمات' }],
  },
];

const ACCOUNT_ITEMS = [
  { id: 'security', label: 'امنیت و نشست‌ها', href: '#security' },
  { id: 'shop', label: 'بازگشت به فروشگاه', href: '#shop' },
  { id: 'logout', label: 'خروج', tone: 'danger' as const },
];

export function ShellDemo({ onExit }: { onExit: () => void }) {
  // The roomy sidebar and the floating tab bar, or the default frame.
  const [isRoomy, setRoomy] = useState(false);
  const items = NAV.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      isCurrent: item.href === '#review',
    })),
  }));
  return (
    <AppShell
      brand={<strong>نسیم</strong>}
      brandMark={<strong>ن</strong>}
      isCollapsible
      navDensity={isRoomy ? 'comfortable' : 'compact'}
      tabsVariant={isRoomy ? 'notch' : 'bar'}
      navLabel="پیمایش اصلی"
      nav={items}
      header={
        <Breadcrumbs
          items={[
            { id: 'home', label: 'داشبورد', href: '#dashboard' },
            { id: 'review', label: 'درخواست‌های نیازمند بررسی' },
          ]}
        />
      }
      topbar={
        <>
          <Button size="sm" variant="secondary" onPress={onExit}>
            بازگشت به نمایشگاه
          </Button>
          <ThemeToggle lightLabel="حالت روشن" darkLabel="حالت تیره" />
        </>
      }
      sidebarFooter={
        <AccountMenu
          name="سارا احمدی"
          description="مدیر"
          items={ACCOUNT_ITEMS}
          onAction={(id) => id === 'logout' && onExit()}
        />
      }
      tabs={[
        { href: '#dashboard', label: 'داشبورد', icon: <MenuIcon /> },
        {
          href: '#review',
          label: 'بررسی',
          icon: <InfoIcon />,
          isCurrent: true,
        },
        { href: '#settings', label: 'تنظیمات', icon: <FilterIcon /> },
      ]}
      contentWidth="full"
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="درخواست‌های نیازمند بررسی"
          description="این صفحه تمام عرض کنار منو را می‌گیرد."
        />
        <NavTabs
          label="بخش‌های بررسی"
          items={[
            { href: '#review', label: 'در انتظار', isCurrent: true },
            { href: '#review-done', label: 'بررسی‌شده' },
            { href: '#review-all', label: 'همه' },
          ]}
        />
        <Notice tone="info">
          نوار بالا هنگام پیمایش می‌ماند و اندازهٔ آن برای پیمایش به یک عنصر
          فوکوس‌شده در نظر گرفته می‌شود.
        </Notice>
        <Button
          variant="secondary"
          className="self-start"
          aria-pressed={isRoomy}
          onPress={() => setRoomy(!isRoomy)}
        >
          منوی جادار و نوار شناور
        </Button>
        <Button
          variant="secondary"
          className="self-start"
          onPress={() => toast.success('ذخیره شد')}
        >
          نمایش پیام
        </Button>
        {Array.from({ length: 24 }, (_, index) => (
          <p key={index} className="rounded-lg bg-surface p-4 text-sm">
            ردیف نمونه {index + 1}
          </p>
        ))}
      </div>
    </AppShell>
  );
}
