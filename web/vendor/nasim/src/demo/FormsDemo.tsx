import { zodResolver } from '@hookform/resolvers/zod';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AmountField,
  Button,
  CheckboxField,
  CheckboxGroupField,
  CodeField,
  DateField,
  DateRangeField,
  DateTimeField,
  FileField,
  FormRoot,
  HexColorPicker,
  MultiSelect,
  NumberField,
  PhoneField,
  RadioGroupField,
  SecretField,
  SelectField,
  SubmitButton,
  SwitchField,
  TextAreaField,
  TextField,
  toast,
} from '..';
import { ActionFormDemo } from './ActionFormDemo';
import { Section } from './PrimitivesDemo';

// Every field in one form, in each state a person meets: empty, filled, read-only, disabled, invalid
// after a failed submit (submit it empty) and with the server's errors.
const need = 'این بخش لازم است';
const schema = z.object({
  email: z.email({ error: 'ایمیل را درست وارد کنید؛ مثلاً name@example.com' }),
  seats: z
    .number({ error: 'تعداد کاربر را وارد کنید' })
    .min(1, { error: 'دست‌کم یک کاربر' }),
  plan: z.string({ error: 'یک پلن انتخاب کنید' }),
  price: z
    .number({ error: 'مبلغ را وارد کنید' })
    .int()
    .min(1000, { error: 'دست‌کم ۱٬۰۰۰ تومان' }),
  mobile: z
    .string()
    .regex(/^\+989\d{9}$/, { error: 'شمارهٔ همراه را کامل وارد کنید' }),
  code: z.string().length(6, { error: 'کد ۶ رقمی را کامل وارد کنید' }),
  birthday: z.string().min(1, { error: 'تاریخ تولد را انتخاب کنید' }),
  renew: z.boolean(),
  note: z
    .string()
    .min(1, { error: need })
    .max(200, { error: 'یادداشت حداکثر ۲۰۰ نویسه است' }),
  mode: z.string({ error: 'حالت را انتخاب کنید' }),
  scopes: z.array(z.string()).min(1, { error: 'دست‌کم یک دسترسی' }),
  expiresAt: z.string().min(1, { error: 'مهلت را انتخاب کنید' }),
  period: z
    .object({ start: z.string(), end: z.string() })
    .refine((range) => range.start !== '', { error: 'بازه را انتخاب کنید' }),
  panels: z.array(z.string()).min(1, { error: 'دست‌کم یک پنل را انتخاب کنید' }),
  apiKey: z.string({ error: 'کلید را وارد کنید' }).min(8, {
    error: 'کلید دست‌کم ۸ نویسه است',
  }),
  receipts: z.array(z.instanceof(File)).min(1, { error: 'رسید را بفرستید' }),
  agree: z.boolean().refine((value) => value, {
    error: 'باید شرایط را بپذیرید',
  }),
});

type Values = z.input<typeof schema>;

const EMPTY: Partial<Values> = {
  email: '',
  mobile: '',
  code: '',
  birthday: '',
  renew: false,
  note: '',
  scopes: [],
  expiresAt: '',
  period: { start: '', end: '' },
  panels: [],
  receipts: [],
  agree: false,
};

function filled(): Values {
  return {
    email: 'sara@example.com',
    seats: 3,
    plan: '90',
    price: 1_250_000,
    mobile: '+989121234567',
    code: '482917',
    birthday: '1995-03-21',
    renew: true,
    note: 'برای فروشگاه کتاب',
    mode: 'live',
    scopes: ['read'],
    expiresAt: '2026-12-01T10:30',
    period: { start: '2026-11-01', end: '2026-11-28' },
    panels: ['de1', 'nl1'],
    apiKey: 'sk-demo',
    receipts: [
      new File(['receipt'], 'رسید-آبان.pdf', { type: 'application/pdf' }),
    ],
    agree: true,
  };
}

const SERVER_ERRORS = {
  email: 'این ایمیل پیش‌تر ثبت شده است.',
  price: 'مبلغ از سقف این درگاه بیشتر است.',
  mobile: 'این شماره به حساب دیگری وصل است.',
  code: 'کد منقضی شده است؛ کد تازه بخواهید.',
  plan: 'این پلن برای حساب شما فعال نیست.',
  birthday: 'سن باید دست‌کم ۱۸ سال باشد.',
  mode: 'حالت واقعی پس از تأیید مدارک باز می‌شود.',
  receipts: 'رسید خوانا نبود؛ تصویر روشن‌تری بفرستید.',
};

const PANELS = [
  { value: 'de1', label: 'پنل آلمان ۱' },
  { value: 'nl1', label: 'پنل هلند ۱' },
  { value: 'tr1', label: 'پنل ترکیه ۱' },
  { value: 'fi1', label: 'پنل فنلاند ۱' },
  { value: 'sold-out', label: 'پنل در دست تعمیر', isDisabled: true },
];

const PLANS = [
  { value: '30', label: '۳۰ روزه، ۵۰ گیگابایت' },
  { value: '90', label: '۹۰ روزه، ۱۵۰ گیگابایت' },
  { value: 'sold-out', label: 'سالانه (ناموجود)', isDisabled: true },
];

const STATES = [
  { id: 'empty', label: 'خالی' },
  { id: 'filled', label: 'پرشده' },
  { id: 'readOnly', label: 'فقط خواندنی' },
  { id: 'disabled', label: 'غیرفعال' },
] as const;
type State = (typeof STATES)[number]['id'];

// What a TanStack mutation does: mutate returns nothing and isPending arrives a task later.
function useFakeMutation(onSettled: () => void) {
  const [isPending, setPending] = useState(false);
  const mutate = () => {
    setTimeout(() => setPending(true), 0);
    setTimeout(() => {
      setPending(false);
      onSettled();
    }, 1500);
  };
  return { isPending, mutate };
}

export function FormsDemo() {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: EMPTY,
  });
  const [state, setState] = useState<State>('empty');
  const [serverSays, setServerSays] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>();
  const save = useFakeMutation(() => {
    if (serverSays) setErrors(SERVER_ERRORS);
    else toast.success('فرم ذخیره شد');
  });
  const choose = (next: State) => {
    setState(next);
    setErrors(undefined);
    form.reset(next === 'empty' ? EMPTY : filled());
  };
  const isReadOnly = state === 'readOnly';
  const isDisabled = state === 'disabled';
  const flags = { isReadOnly, isDisabled };
  const [brand, setBrand] = useState('#0B905D');
  return (
    <Section title="فرم‌ها">
      <div className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-surface">
        <Choice label="حالت فیلدها">
          {STATES.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={state === item.id ? 'primary' : 'secondary'}
              aria-pressed={state === item.id}
              onPress={() => choose(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </Choice>
        <Choice label="پاسخ سرور">
          <Button
            size="sm"
            variant={serverSays ? 'primary' : 'secondary'}
            aria-pressed={serverSays}
            onPress={() => setServerSays((on) => !on)}
          >
            ذخیره با خطای سرور
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onPress={() => setErrors(SERVER_ERRORS)}
          >
            نمایش خطاهای سرور
          </Button>
        </Choice>
        <p className="text-sm text-muted">
          فرم خالی را بفرستید تا پیام‌ها و جای فوکوس را ببینید؛ با «ذخیره با
          خطای سرور» پاسخ سرور روی فیلدهایش می‌نشیند.
        </p>
      </div>
      <FormRoot
        form={form}
        className="flex max-w-md flex-col gap-4"
        isPending={save.isPending}
        errors={errors}
        formError={errors ? 'ذخیره نشد؛ پیام هر فیلد را ببینید.' : null}
        onSubmit={() => {
          setErrors(undefined);
          save.mutate();
        }}
      >
        <TextField
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          label="ایمیل"
          isRequired
          {...flags}
        />
        <AmountField
          name="price"
          label="قیمت"
          unit="toman"
          description="قیمتی که خریدار می‌پردازد."
          isRequired
          {...flags}
        />
        <PhoneField
          name="mobile"
          label="شمارهٔ همراه"
          description="برای پیامک رسید."
          isRequired
          {...flags}
        />
        <CodeField
          name="code"
          label="کد تأیید"
          description="کدی که با پیامک رسید."
          isRequired
          onComplete={() => toast('کد کامل شد')}
          {...flags}
        />
        <DateField
          name="birthday"
          label="تاریخ تولد"
          maxValue="2008-11-28"
          isRequired
          {...flags}
        />
        <NumberField
          name="seats"
          label="تعداد کاربر"
          minValue={1}
          maxValue={10}
          isRequired
          {...flags}
        />
        <SelectField
          name="plan"
          label="پلن"
          options={PLANS}
          isRequired
          {...flags}
        />
        <SwitchField
          name="renew"
          label="تمدید خودکار"
          description="در پایان دوره از کیف پول کم می‌شود."
          {...flags}
        />
        <TextAreaField
          name="note"
          label="یادداشت"
          description="برای شناختن سرویس بعداً."
          isRequired
          {...flags}
        />
        <RadioGroupField
          name="mode"
          label="حالت"
          isRequired
          options={[
            {
              value: 'live',
              label: 'واقعی',
              description: 'پرداخت‌ها حساب می‌شوند.',
            },
            { value: 'sandbox', label: 'آزمایشی' },
          ]}
          {...flags}
        />
        <CheckboxGroupField
          name="scopes"
          label="دسترسی‌ها"
          isRequired
          options={[
            { value: 'read', label: 'خواندن' },
            { value: 'write', label: 'نوشتن' },
          ]}
          {...flags}
        />
        <DateTimeField name="expiresAt" label="مهلت" isRequired {...flags} />
        <DateRangeField
          name="period"
          label="بازهٔ گزارش"
          isRequired
          {...flags}
        />
        <MultiSelect
          name="panels"
          label="پنل‌های مجاز"
          description="سرویس فقط روی پنل‌های انتخاب‌شده ساخته می‌شود."
          options={PANELS}
          isRequired
          {...flags}
        />
        <SecretField
          name="apiKey"
          label="کلید API"
          isSet={false}
          isRequired
          {...flags}
        />
        <FileField
          name="receipts"
          label="رسیدها"
          acceptedTypes={['image/*', 'application/pdf']}
          maxSize={5 * 1024 * 1024}
          maxFiles={3}
          showPreview
          isRequired
          {...flags}
        />
        <HexColorPicker
          value={brand}
          onChange={setBrand}
          label="رنگ برند"
          hueLabel="فام"
          presetsLabel="رنگ‌های آماده"
          presets={['#0B905D', '#245BAA', '#B42338']}
          fallback="#0B905D"
        />
        <CheckboxField
          name="agree"
          label="شرایط استفاده را می‌پذیرم"
          {...flags}
        />
        <SubmitButton isDisabled={isDisabled || isReadOnly}>ذخیره</SubmitButton>
      </FormRoot>
      <ActionFormDemo />
    </Section>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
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
