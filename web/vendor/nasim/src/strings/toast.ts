// The toast region's words (its name, its close button, its spinner). The provider draws it in an
// app's root layout, which a bundler splits from the pages: a module both import is copied into each, so
// the layout imports these three words and not the pages' words in `base.ts`.
export const close = 'بستن';
export const loading = 'در حال بارگذاری';
export const region = 'اعلان‌ها';
