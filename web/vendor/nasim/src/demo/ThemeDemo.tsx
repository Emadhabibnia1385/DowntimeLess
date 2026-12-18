import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { SectionCard, TextField, useTheme } from '..';
import { Section } from './PrimitivesDemo';

// The theme laid out for a reader: every value is read from the page, so it shows what is in force
// (Nasim's own tokens or the product's palette, light or dark).
const NEUTRALS = [
  ['background', 'صفحه'],
  ['surface', 'کارت'],
  ['surface-secondary', 'لایهٔ بالاتر'],
  ['surface-tertiary', 'ردیف انتخاب‌شده، دکمهٔ دوم'],
  ['overlay', 'پنجره و منو'],
  ['field-background', 'فیلد'],
  ['separator', 'جداکننده'],
  ['border', 'لبهٔ کارت'],
  ['field-border-rest', 'لبهٔ فیلد'],
  ['field-border', 'لبهٔ چک‌باکس و کلید (۳ به ۱)'],
  ['muted', 'متن کم‌رنگ'],
  ['foreground', 'متن'],
] as const;

const ACCENT = [
  ['accent', 'رنگ برند'],
  ['accent-hover', 'برند، زیر نشانگر'],
  ['accent-foreground', 'متن روی برند'],
  ['accent-soft', 'زمینهٔ ملایم'],
  ['accent-soft-foreground', 'متن روی زمینهٔ ملایم'],
  ['focus', 'حلقهٔ فوکوس'],
] as const;

const STATUSES = [
  ['success', 'موفق'],
  ['warning', 'هشدار'],
  ['danger', 'خطا'],
  ['info', 'اطلاع'],
] as const;

const SURFACES = [
  ['background', 'صفحه'],
  ['surface', 'کارت'],
  ['surface-secondary', 'لایهٔ بالاتر'],
  ['overlay', 'پنجره'],
] as const;

const RADII = [
  ['--radius-sm', 'ریز'],
  ['--radius-lg', 'پایه'],
  ['--radius-field', 'فیلد'],
  ['--radius-2xl', 'کارت'],
  ['--radius-3xl', 'پنجره'],
] as const;

const tokenVar = (name: string) => `var(--${name})`;
// The fields here only show how they are drawn.
const ignore = () => undefined;

function Swatch({ name, label }: { name: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState('');
  // A frame later: the provider and the gallery switch the theme and the palette in their own effects.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (ref.current)
        setValue(
          getComputedStyle(ref.current).backgroundColor.replace(
            /(\d+\.\d{3})\d+/g,
            '$1',
          ),
        );
    });
    return () => cancelAnimationFrame(frame);
  });
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div
        ref={ref}
        className="size-10 shrink-0 rounded-lg border border-border"
        style={{ background: tokenVar(name) }}
      />
      <div className="min-w-0 text-xs">
        <p className="font-medium text-foreground">{label}</p>
        <p dir="ltr" className="text-start font-mono break-all text-muted">
          --{name} {value}
        </p>
      </div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}

const grid = 'grid grid-cols-1 gap-3 sm:grid-cols-2';

export function ThemeDemo() {
  // Re-renders, and so re-reads every value, when the theme changes.
  useTheme();
  return (
    <Section title="تم نسیم">
      <Block title="خنثی‌ها، از صفحه تا متن">
        <div className={grid}>
          {NEUTRALS.map(([name, label]) => (
            <Swatch key={name} name={name} label={label} />
          ))}
        </div>
      </Block>

      <Block title="رنگ برند">
        <div className={grid}>
          {ACCENT.map(([name, label]) => (
            <Swatch key={name} name={name} label={label} />
          ))}
        </div>
      </Block>

      <Block title="لایه‌ها: صفحه، کارت، لایهٔ بالاتر، فیلد">
        <div className="rounded-2xl bg-background p-4">
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-surface">
            <p className="text-sm text-foreground">کارت</p>
            <div className="mt-3 rounded-xl bg-surface-secondary p-4">
              <p className="text-sm text-foreground">لایهٔ بالاتر</p>
              <div className="mt-3 rounded-field border border-(--field-border-rest) bg-field-background px-3 py-2 text-sm text-muted shadow-field">
                فیلد
              </div>
            </div>
          </div>
        </div>
      </Block>

      <Block title="فیلد روی صفحه و روی کارت">
        <div className="flex flex-col gap-4" data-testid="theme-fields">
          <TextField
            label="روی صفحه"
            placeholder="سفید، با سایهٔ نرم"
            value=""
            onChange={ignore}
          />
          <SectionCard title="روی کارت">
            <div className="flex flex-col gap-3">
              <TextField
                label="نام فروشگاه"
                placeholder="پُر، بی‌قاب"
                value=""
                onChange={ignore}
              />
              <TextField
                label="نشانی پشتیبانی"
                value=""
                onChange={ignore}
                errorMessage="نشانی درست نیست."
              />
            </div>
          </SectionCard>
        </div>
      </Block>

      <Block title="سایه‌ها و لبه‌ها">
        <div className={grid}>
          <div className="rounded-2xl border border-border bg-surface p-4 text-sm shadow-surface">
            کارت: لبهٔ مویی و سایهٔ کارت
          </div>
          <div className="rounded-3xl bg-overlay p-4 text-sm shadow-overlay">
            پنجره و منو: سایهٔ لایهٔ رو
          </div>
          <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4 text-xs text-muted">
            <span>جداکننده</span>
            <hr className="border-separator" />
            <span>لبهٔ کارت</span>
            <hr className="border-border" />
            <span>لبهٔ فیلد</span>
            <hr className="border-(--field-border-rest)" />
            <span>لبهٔ چک‌باکس و کلید (۳ به ۱)</span>
            <hr className="border-field-border" />
          </div>
        </div>
      </Block>

      <Block title="گردی گوشه‌ها">
        <div className="flex flex-wrap gap-3">
          {RADII.map(([radius, label]) => (
            <div
              key={radius}
              className="grid size-20 place-items-center border border-border bg-surface text-xs text-muted"
              style={{ borderRadius: `var(${radius})` } as CSSProperties}
            >
              {label}
            </div>
          ))}
        </div>
      </Block>

      <Block title="حلقهٔ فوکوس روی هر لایه">
        <div className="flex flex-wrap gap-4">
          {SURFACES.map(([name, label]) => (
            <div
              key={name}
              className="rounded-2xl p-4"
              style={{ background: tokenVar(name) }}
            >
              <span className="inline-block rounded-3xl bg-default px-4 py-2 text-sm text-foreground outline-2 outline-offset-2 outline-focus outline-solid">
                {label}
              </span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="وضعیت‌ها: پر، ملایم، متن">
        <div className="flex flex-col gap-3">
          {STATUSES.map(([name, label]) => (
            <div key={name} className="flex flex-wrap items-center gap-3">
              <span
                className="rounded-3xl px-3 py-1 text-sm font-medium"
                style={{
                  background: tokenVar(name),
                  color: tokenVar(`${name}-foreground`),
                }}
              >
                {label}
              </span>
              <span
                className="rounded-3xl px-3 py-1 text-sm font-medium"
                style={{
                  background: tokenVar(`${name}-soft`),
                  color: tokenVar(`${name}-soft-foreground`),
                }}
              >
                {label}، ملایم
              </span>
              <span
                className="text-sm"
                style={{ color: tokenVar(`${name}-soft-foreground`) }}
              >
                {label}، متن روی کارت
              </span>
            </div>
          ))}
        </div>
      </Block>
    </Section>
  );
}
