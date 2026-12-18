import { close, loading, region } from './toast';

// The words a page can show before anything in it is opened: a field's message, a loading label, the
// offline notice. Kept apart from `t`, which holds every part's words (banks, keys, tables, toolbars),
// so a buyer's page with one plain field does not download those.

export const common = {
  back: 'بازگشت',
  cancel: 'انصراف',
  clearSearch: 'پاک کردن جست‌وجو',
  close,
  closeDialog: 'بستن پنجره',
  confirm: 'تأیید',
  copied: 'کپی شد',
  copy: 'کپی',
  copyFailed: 'کپی نشد',
  copyFailedHint: 'متن انتخاب شد؛ آن را دستی کپی کنید.',
  copyFailedByHand: 'کپی نشد؛ مقدار را دستی انتخاب و کپی کنید.',
  copyOf: (label: string) => `کپی ${label}`,
  loading,
  retry: 'تلاش دوباره',
  selectPlaceholder: 'انتخاب کنید',
};

export const toast = { region };

// What a native form says when the browser's own check fails: each says the actual reason.
export const validation = {
  required: 'این بخش را پر کنید.',
  // said after a select's label: its trigger is a button, which cannot be marked required
  requiredMark: 'الزامی',
  choose: 'یکی را انتخاب کنید.',
  check: 'برای ادامه این گزینه را بزنید.',
  tooShort: (count: string) => `دست‌کم ${count} نویسه بنویسید.`,
  tooLong: (count: string) => `حداکثر ${count} نویسه بنویسید.`,
  email: 'نشانی ایمیل درست نیست؛ مثلاً name@example.com',
  url: 'نشانی وب درست نیست؛ با https:// شروع کنید.',
  pattern: 'قالب این مقدار درست نیست.',
  min: (value: string) => `کمتر از ${value} پذیرفته نیست.`,
  max: (value: string) => `بیشتر از ${value} پذیرفته نیست.`,
  invalid: 'این مقدار درست نیست.',
};

export const state = {
  errorTitle: 'بارگذاری انجام نشد',
  errorMessage: 'اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
  contactSupport: 'تماس با پشتیبانی',
  trackingCode: 'کد پیگیری',
  retryIn: (seconds: string) => `تلاش دوباره (${seconds} ثانیه)`,
  emptyTable: 'موردی برای نمایش وجود ندارد.',
  noResultsTitle: 'موردی پیدا نشد',
  noResults: 'جست‌وجو یا فیلترها را تغییر دهید.',
  clearFilters: 'پاک کردن فیلترها',
  refreshFailed: 'به‌روزرسانی انجام نشد',
  staleRows: 'آنچه می‌بینید آخرین اطلاعات دریافت‌شده است.',
  offline:
    'اتصال اینترنت برقرار نیست. پس از برقراری اتصال، اطلاعات به‌روز می‌شود.',
};

// Persian digits and grouping come from Intl, never from string replacement.
const numbers = new Intl.NumberFormat('fa-IR');

export function formatNumber(value: number): string {
  return numbers.format(value);
}
