'use client';

import { type ReactNode, useLayoutEffect, useState } from 'react';
import { Button, NasimStyle, PageHeader, useTheme } from '..';
import { CompositesDemo } from './CompositesDemo';
import { AnalyticsDemo } from './AnalyticsDemo';
import { DashboardDemo } from './DashboardDemo';
import { FormsDemo } from './FormsDemo';
import { OverlaysDemo } from './OverlaysDemo';
import { PrimitivesDemo } from './PrimitivesDemo';
import { ShellDemo } from './ShellDemo';
import { ThemeDemo } from './ThemeDemo';

// A gallery for development, rendered under the app's NasimApp; its copy lives here.
const THEME_COPY = {
  label: 'ظاهر برنامه',
  light: 'روشن',
  dark: 'تیره',
  system: 'مطابق دستگاه',
  telegram: 'مطابق تلگرام',
};

const ACCENTS = [
  { name: 'فروشگاه', value: undefined },
  { name: 'قرمز', value: '#e11d48' },
  { name: 'زرد', value: '#facc15' },
  { name: 'سبز', value: '#16a34a' },
  { name: 'مشکی', value: '#111111' },
  { name: 'سفید', value: '#ffffff' },
];

export function NasimDemo() {
  const [accent, setAccent] = useState<string | undefined>();
  const [shell, setShell] = useState(false);
  const [own, setOwn] = useState(false);
  useLayoutEffect(() => (own ? hidePalette() : undefined), [own]);
  if (shell) return <ShellDemo onExit={() => setShell(false)} />;
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-10 px-(--nasim-page-gutter) py-6">
      {/* The tenant accent as an app renders it: a stylesheet, which React puts in <head> before paint. */}
      <NasimStyle accent={accent} />
      <PageHeader
        title="نسیم"
        description="سیستم طراحی فروشگاه: قطعه‌ها، فرم‌ها و رنگ‌ها در حالت روشن و تیره."
      />
      <Controls accent={accent} onAccent={setAccent} own={own} onOwn={setOwn} />
      <Button size="sm" variant="secondary" onPress={() => setShell(true)}>
        نمایش قاب برنامه
      </Button>
      <ThemeDemo />
      <PrimitivesDemo />
      <CompositesDemo />
      <OverlaysDemo />
      <DashboardDemo />
      <AnalyticsDemo />
      <FormsDemo />
    </main>
  );
}

// Nasim's own theme under a product's palette: the palette's stylesheet is switched off, not removed.
function hidePalette() {
  const sheets = [
    ...document.querySelectorAll<HTMLStyleElement>(
      'style[data-href="nasim-palette"]',
    ),
  ].flatMap((style) => (style.sheet ? [style.sheet] : []));
  for (const sheet of sheets) sheet.disabled = true;
  return () => {
    for (const sheet of sheets) sheet.disabled = false;
  };
}

// More contrast as an app asks for it: data-contrast="more" on <html> (README «More contrast, and WCAG 1.4.11»).
// It starts from what the host set (none, or more) and gives the host's value back when it leaves.
function ContrastControl() {
  const [more, setMore] = useState<boolean>();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const host = root.dataset.contrast;
    if (more === undefined) {
      setMore(host === 'more');
      return undefined;
    }
    if (more) root.dataset.contrast = 'more';
    else delete root.dataset.contrast;
    return () => {
      if (host === undefined) delete root.dataset.contrast;
      else root.dataset.contrast = host;
    };
  }, [more]);
  return (
    <Group label="کنتراست">
      {[
        { value: false, label: 'عادی' },
        { value: true, label: 'بیشتر' },
      ].map((item) => (
        <Button
          key={item.label}
          size="sm"
          variant={more === item.value ? 'primary' : 'secondary'}
          aria-pressed={more === item.value}
          onPress={() => setMore(item.value)}
        >
          {item.label}
        </Button>
      ))}
    </Group>
  );
}

function Controls({
  accent,
  onAccent,
  own,
  onOwn,
}: {
  accent: string | undefined;
  onAccent: (value: string | undefined) => void;
  own: boolean;
  onOwn: (value: boolean) => void;
}) {
  const { mode, setMode, scheme, setScheme } = useTheme();
  const modes = [
    { value: 'light', label: THEME_COPY.light },
    { value: 'dark', label: THEME_COPY.dark },
    { value: 'system', label: THEME_COPY.system },
    { value: 'telegram', label: THEME_COPY.telegram },
  ] as const;
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-surface">
      <Group label={THEME_COPY.label}>
        {modes.map((item) => (
          <Button
            key={item.value}
            size="sm"
            variant={mode === item.value ? 'primary' : 'secondary'}
            aria-pressed={mode === item.value}
            onPress={() => setMode(item.value)}
          >
            {item.label}
          </Button>
        ))}
      </Group>
      {mode === 'telegram' ? (
        <Group label="رنگ‌بندی تلگرام (شبیه‌سازی)">
          {(['light', 'dark'] as const).map((next) => (
            <Button
              key={next}
              size="sm"
              variant={scheme === next ? 'primary' : 'secondary'}
              aria-pressed={scheme === next}
              onPress={() => setScheme(next)}
            >
              {next === 'light' ? THEME_COPY.light : THEME_COPY.dark}
            </Button>
          ))}
        </Group>
      ) : null}
      <ContrastControl />
      <Group label="رنگ‌بندی">
        {[
          { value: true, label: 'تم خود نسیم' },
          { value: false, label: 'رنگ‌های محصول' },
        ].map((item) => (
          <Button
            key={item.label}
            size="sm"
            variant={own === item.value ? 'primary' : 'secondary'}
            aria-pressed={own === item.value}
            onPress={() => onOwn(item.value)}
          >
            {item.label}
          </Button>
        ))}
      </Group>
      <Group label="رنگ برند فروشگاه">
        {ACCENTS.map((item) => (
          <Button
            key={item.name}
            size="sm"
            variant={accent === item.value ? 'primary' : 'secondary'}
            aria-pressed={accent === item.value}
            onPress={() => onAccent(item.value)}
          >
            {item.name}
          </Button>
        ))}
      </Group>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="me-2 text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}
