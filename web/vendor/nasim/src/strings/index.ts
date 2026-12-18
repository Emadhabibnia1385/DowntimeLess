import { common, formatNumber, state, toast, validation } from './base';
import { reactAria } from './react-aria';

// Only the words Nasim itself shows; a screen passes its own copy to the components as props.
export const t = {
  common,
  confirm: {
    reason: 'دلیل',
    reasonOptional: 'دلیل (اختیاری)',
    reasonAtLeast: (count: string) => `دست‌کم ${count} نویسه بنویسید.`,
    typeToConfirm: (phrase: string) => `برای تأیید، «${phrase}» را بنویسید`,
  },
  formDialog: {
    discardTitle: 'تغییرات ذخیره‌نشده دور ریخته شود؟',
    discardDescription: 'آنچه در این فرم نوشته‌اید از دست می‌رود.',
    discard: 'دور ریختن تغییرات',
    keepEditing: 'ادامهٔ ویرایش',
  },
  secret: {
    stored: 'ثبت شده',
    willClear: 'پس از ذخیره پاک می‌شود',
    replace: 'جایگزینی',
    clear: 'پاک کردن',
    undoClear: 'بازگرداندن',
    show: 'نمایش مقدار',
    hide: 'پنهان کردن مقدار',
  },
  bank: {
    melli: 'بانک ملی ایران',
    mellat: 'بانک ملت',
    saderat: 'بانک صادرات ایران',
    tejarat: 'بانک تجارت',
    sepah: 'بانک سپه',
    keshavarzi: 'بانک کشاورزی',
    maskan: 'بانک مسکن',
    parsian: 'بانک پارسیان',
    pasargad: 'بانک پاسارگاد',
    shahr: 'بانک شهر',
    resalat: 'بانک رسالت',
    mehriran: 'بانک قرض‌الحسنه مهر ایران',
    sina: 'بانک سینا',
    gardeshgari: 'بانک گردشگری',
    khavarmianeh: 'بانک خاورمیانه',
    saman: 'بانک سامان',
    refah: 'بانک رفاه کارگران',
    dey: 'بانک دی',
    karafarin: 'بانک کارآفرین',
    ayandeh: 'بانک آینده',
    eghtesadnovin: 'بانک اقتصاد نوین',
    sarmayeh: 'بانک سرمایه',
    post: 'پست بانک ایران',
    toseetaavon: 'بانک توسعه تعاون',
    sanatmadan: 'بانک صنعت و معدن',
    iranzamin: 'بانک ایران زمین',
    melal: 'مؤسسه اعتباری ملل',
  },
  bankCard: {
    generic: 'کارت بانکی',
    label: (bank: string, last?: string) =>
      last ? `کارت ${bank}، پایان ${last}` : `کارت ${bank}`,
    numberOf: (bank?: string) => (bank ? `شماره کارت ${bank}` : 'شماره کارت'),
  },
  usageBar: {
    warning: 'نزدیک به سقف',
    danger: 'به سقف رسیده',
    unlimited: 'نامحدود',
  },
  viewer: {
    toolbar: 'ابزار نمایش',
    stage: 'ناحیهٔ نمایش',
    zoomIn: 'بزرگ‌نمایی',
    zoomOut: 'کوچک‌نمایی',
    zoomLevel: 'میزان بزرگ‌نمایی',
    rotate: 'چرخاندن',
    reset: 'بازنشانی نما',
    download: 'دانلود',
    failed: 'نمایش فایل انجام نشد',
    failedHint: 'اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
    pdfFallback: 'این مرورگر نمی‌تواند PDF را نمایش دهد.',
    pdfFallbackHint: 'فایل را دانلود کنید و با برنامهٔ دیگری باز کنید.',
  },
  toast,
  shell: {
    openMenu: 'باز کردن منو',
    closeMenu: 'بستن منو',
    collapseSidebar: 'جمع کردن منوی کناری',
    expandSidebar: 'باز کردن منوی کناری',
    badge: (count: string) => `${count} مورد در انتظار`,
    filterNav: 'جست‌وجوی صفحه',
    noNavMatch: 'صفحه‌ای با این نام نیست.',
    moreActions: 'کارهای بیشتر',
    linkAway: 'به سایت دیگر',
    linkNewTab: 'در برگهٔ تازه',
  },
  pager: {
    label: 'صفحه‌بندی',
    previous: 'صفحه قبل',
    next: 'صفحه بعد',
    page: (page: string) => `صفحه ${page}`,
    pageOf: (page: string, total: string) => `صفحه ${page} از ${total}`,
    refreshing: 'در حال به‌روزرسانی',
    loadMore: 'نمایش بیشتر',
    loadedMore: (count: string) => `${count} مورد دیگر نمایش داده شد`,
  },
  table: {
    selectAll: 'انتخاب همه',
    selectRow: 'انتخاب ردیف',
    details: 'جزئیات',
    summary: (from: string, to: string, total: string) =>
      `${from} تا ${to} از ${total}`,
    pageSize: 'تعداد در صفحه',
    pageChosen: (count: string) => `همهٔ ${count} مورد این صفحه انتخاب شد.`,
    chooseAllMatching: (total: string) => `انتخاب همهٔ ${total} مورد`,
    allChosen: (total: string) => `همهٔ ${total} مورد انتخاب شد.`,
    clearSelection: 'پاک کردن انتخاب',
    selectionCap: (max: string) =>
      `حداکثر ${max} مورد را می‌توان با هم انتخاب کرد.`,
    edit: (label: string) => `ویرایش ${label}`,
    saving: 'در حال ذخیره',
    saveFailed: 'ذخیره نشد. دوباره امتحان کنید.',
    editHint: 'Enter ذخیره، Esc انصراف',
    groupCount: (count: string) => `${count} مورد`,
  },
  toolbar: {
    all: 'همه',
    clearFacet: (name: string) => `پاک کردن ${name}`,
    moreSelected: (first: string, others: string) =>
      `${first} و ${others} مورد دیگر`,
    sort: 'مرتب‌سازی',
    sortDirection: 'جهت مرتب‌سازی',
    ascending: 'صعودی',
    descending: 'نزولی',
    refresh: 'به‌روزرسانی',
    refreshing: 'در حال به‌روزرسانی',
    autoRefresh: 'به‌روزرسانی خودکار',
    autoRefreshOff: 'خاموش',
    everySeconds: (seconds: string) => `هر ${seconds} ثانیه`,
    columns: 'ستون‌ها',
    filters: 'فیلترها',
    filtersChosen: (label: string, count: string) =>
      `${label}، ${count} مورد انتخاب شده`,
    clearAll: 'پاک کردن همه',
    chosenFilters: 'فیلترهای انتخاب‌شده',
    removeFilter: (name: string) => `حذف فیلتر ${name}`,
    chosenValue: (filter: string, value: string) => `${filter}: ${value}`,
    autoRefreshNamed: (every: string, isPaused: boolean) =>
      `به‌روزرسانی خودکار: ${every}${isPaused ? '، متوقف' : ''}`,
    pause: 'توقف موقت',
    resume: 'ادامه',
    refreshed: 'به‌روز شد',
    refreshFailed: 'به‌روزرسانی انجام نشد',
    lastUpdated: (when: string) => `آخرین به‌روزرسانی ${when}`,
    justNow: 'لحظاتی پیش',
    showResults: (count: string) => `نمایش ${count} نتیجه`,
    noResults: 'نتیجه‌ای ندارد',
    rangeFrom: 'از',
    rangeTo: 'تا',
    rangeBetween: (from: string, to: string) => `${from} تا ${to}`,
    rangeAtLeast: (from: string) => `از ${from}`,
    rangeAtMost: (to: string) => `تا ${to}`,
  },
  actionBar: {
    label: 'اقدام‌های گروهی',
    clear: 'پاک کردن انتخاب',
  },
  rowActions: {
    more: 'اقدام‌های بیشتر',
  },
  // pages group: ListPage
  listPage: {
    label: 'فهرست',
    toolbar: (label: string) => `ابزارهای ${label}`,
    search: (label: string) => `جست‌وجو در ${label}`,
    tabs: 'وضعیت',
    chosen: (count: string) => `${count} مورد انتخاب شد`,
    rowActions: 'اقدام‌ها',
  },
  tabs: {
    scrollStart: 'پیمایش زبانه‌ها به چپ',
    scrollEnd: 'پیمایش زبانه‌ها به راست',
    scrollUp: 'پیمایش زبانه‌ها به بالا',
    scrollDown: 'پیمایش زبانه‌ها به پایین',
  },
  sortableList: {
    moveUp: (name: string) => `بردن ${name} به بالا`,
    moveDown: (name: string) => `بردن ${name} به پایین`,
    moved: (name: string, position: string, total: string) =>
      `${name} در جایگاه ${position} از ${total} قرار گرفت.`,
  },
  calendar: {
    // HeroUI words this button itself («Mehr 1405 AP, year selector»); the month and year stay visible
    selectYear: 'انتخاب سال',
    label: 'تقویم',
    time: 'ساعت',
    clear: 'پاک کردن',
  },
  validation,
  amount: {
    toman: 'تومان',
    rial: 'ریال',
    wrongUnit: (given: string, wanted: string) =>
      `این مبلغ به ${given} است؛ آن را به ${wanted} بنویسید.`,
    unclear: 'این متن یک مبلغ خوانده نشد؛ فقط خود مبلغ را بنویسید.',
    scaleWord: 'مبلغ را کامل و با رقم بنویسید، بدون «هزار» یا «میلیون».',
  },
  multiSelect: {
    placeholder: 'جست‌وجو و انتخاب',
    remove: 'حذف',
    selected: 'انتخاب‌شده‌ها',
    clear: 'پاک کردن همه',
    noResults: 'موردی پیدا نشد.',
  },
  breadcrumbs: {
    label: 'مسیر صفحه',
    folded: 'بخش‌های میانی مسیر',
  },
  kbd: {
    command: 'کامند',
    shift: 'شیفت',
    ctrl: 'کنترل',
    option: 'آپشن',
    alt: 'آلت',
    win: 'ویندوز',
    enter: 'اینتر',
    delete: 'حذف',
    escape: 'اسکیپ',
    tab: 'تب',
    capslock: 'کپس‌لاک',
    space: 'فاصله',
    fn: 'اف‌ان',
    up: 'فلش بالا',
    down: 'فلش پایین',
    left: 'فلش چپ',
    right: 'فلش راست',
    pageup: 'صفحهٔ بالا',
    pagedown: 'صفحهٔ پایین',
    home: 'هوم',
    end: 'اند',
    help: 'راهنما',
  },
  trend: {
    up: (percent: string) => `افزایش ${percent}`,
    down: (percent: string) => `کاهش ${percent}`,
    flat: 'بدون تغییر',
    none: 'بدون مقایسه',
  },
  areaChart: {
    hint: 'با کلیدهای جهت‌نمای چپ و راست، نقطه‌ها را یکی‌یکی مرور کنید.',
    noData: 'بدون داده',
  },
  columnChart: {
    hint: 'با کلیدهای جهت‌نمای چپ و راست، ستون‌ها را یکی‌یکی مرور کنید.',
  },
  stepper: {
    position: (step: string, total: string, name: string) =>
      `مرحله ${step} از ${total}: ${name}`,
  },
  // flows (round four): ResultState, LinkList, Wizard, Summary, SearchPicker
  linkList: {
    empty: 'موردی برای نمایش نیست.',
    loading: 'در حال بارگذاری',
  },
  wizard: {
    next: 'ادامه',
    back: 'مرحلهٔ قبل',
    finish: 'تأیید و پایان',
  },
  summary: {
    total: 'مبلغ قابل پرداخت',
    free: 'رایگان',
  },
  searchPicker: {
    placeholder: 'نام، شناسه یا شماره را بنویسید',
    searching: 'در حال جست‌وجو…',
    noResults: 'نتیجه‌ای پیدا نشد.',
    failed: 'جست‌وجو انجام نشد؛ دوباره بنویسید یا کمی بعد امتحان کنید.',
    tooShort: (count: string) => `برای جست‌وجو دست‌کم ${count} نویسه بنویسید.`,
  },
  split: {
    back: 'بازگشت به فهرست',
    details: 'جزئیات',
    nothingChosen: 'موردی انتخاب نشده',
    chooseOne: 'یکی از فهرست را باز کنید تا اینجا نشان داده شود.',
  },
  conversation: {
    log: 'پیام‌ها',
    me: 'شما',
    them: 'مخاطب',
    today: 'امروز',
    yesterday: 'دیروز',
    empty: 'هنوز پیامی نیست',
    emptyHint: 'نخستین پیام را بنویسید.',
    older: 'نمایش پیام‌های قبلی',
    latest: 'رفتن به آخرین پیام',
    newMessages: (count: string) => `${count} پیام تازه`,
    sending: 'در حال ارسال',
    failed: 'ارسال نشد',
    retry: 'ارسال دوباره',
    unread: (count: string) => `${count} پیام خوانده‌نشده`,
    file: (name: string, size: string) => (size ? `${name}، ${size}` : name),
    photo: (name: string) => `تصویر ${name}`,
    listEmpty: 'گفتگویی نیست',
    listEmptyHint: 'گفتگوهای تازه اینجا نشان داده می‌شوند.',
  },
  // settings group: DecisionBar, FormPage and the settings rows
  decisionBar: {
    label: 'کارهای این مورد',
  },
  saveBar: {
    save: 'ذخیرهٔ تغییرات',
    discard: 'دور ریختن',
    changes: (count: string) => `${count} تغییر ذخیره‌نشده`,
    unsaved: 'تغییرات ذخیره‌نشده',
    failed: 'ذخیره نشد. دوباره تلاش کنید.',
  },
  leave: {
    title: 'بدون ذخیره از این صفحه می‌روید؟',
    description: 'تغییراتی که ذخیره نکرده‌اید از دست می‌رود.',
    leave: 'رفتن بدون ذخیره',
    stay: 'ماندن در صفحه',
  },
  settings: {
    saving: 'در حال ذخیره…',
    saved: 'ذخیره شد',
    failed: 'ذخیره نشد؛ مقدار قبلی برگشت.',
    retry: 'تلاش دوباره',
    turnOn: 'روشن کردن',
    turnOff: 'خاموش کردن',
  },
  state,
  reactAria,
};

export { formatNumber };

// Digits only, as a string: «۰۰۷۸», no grouping and no lost leading zeros.
const digits = new Intl.NumberFormat('fa-IR', { useGrouping: false });
const percents = new Intl.NumberFormat('fa-IR', { style: 'percent' });

// A fraction as a percent in Persian digits: 1.5 is «۱۵۰٪».
export function formatPercent(fraction: number): string {
  return percents.format(fraction);
}

const changes = new Intl.NumberFormat('fa-IR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

// The size of a change as a percent with one decimal at most, no sign: -0.034 is «۳٫۴٪».
export function formatChange(fraction: number): string {
  return changes.format(Math.abs(fraction));
}

const relative = new Intl.RelativeTimeFormat('fa-IR', { numeric: 'auto' });

// How long ago, in the largest whole unit: «۲ دقیقه پیش»; under a minute it does not count seconds.
export function formatAgo(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (seconds < 60) return t.toolbar.justNow;
  if (seconds < 3600)
    return relative.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86_400)
    return relative.format(-Math.floor(seconds / 3600), 'hour');
  return relative.format(-Math.floor(seconds / 86_400), 'day');
}

export function persianDigits(value: string): string {
  return value.replace(/\d/g, (digit) => digits.format(Number(digit)));
}
