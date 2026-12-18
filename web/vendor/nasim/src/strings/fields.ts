// The words of the fields only some pages use (a phone, a code, files): a module of their own, so a
// page with a plain form does not download them with `t`.
export const fieldWords = {
  phone: {
    invalid: 'شمارهٔ همراه درست نیست؛ مثلاً ۰۹۱۲۱۲۳۴۵۶۷',
  },
  code: {
    incomplete: (length: string) => `کد ${length} رقمی را کامل وارد کنید.`,
  },
  file: {
    choose: 'انتخاب فایل',
    drop: 'یا فایل را اینجا رها کنید',
    remove: (name: string) => `حذف ${name}`,
    chosen: 'فایل‌های انتخاب‌شده',
    types: (types: string) => `قالب‌های پذیرفته: ${types}`,
    maxSize: (size: string) => `حداکثر ${size} برای هر فایل`,
    maxCount: (count: string) => `تا ${count} فایل`,
    tooBig: (size: string) => `این فایل بزرگ‌تر از ${size} است.`,
    wrongType: 'قالب این فایل پذیرفته نیست.',
    tooMany: (count: string) =>
      `بیش از ${count} فایل نمی‌شود؛ این یکی افزوده نشد.`,
    required: 'فایلی انتخاب کنید.',
    preparing: 'در حال آماده‌سازی فایل…',
    notReady: 'فایل هنوز آماده می‌شود؛ چند لحظه بعد دوباره بفرستید.',
    image: 'تصویر',
    or: 'یا',
  },
  color: {
    hex: 'کد رنگ',
  },
};
