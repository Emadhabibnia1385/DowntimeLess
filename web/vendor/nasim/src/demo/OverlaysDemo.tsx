import { type ReactNode, useState } from 'react';
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  FormDialog,
  KeyValueList,
  Modal,
  SidePanel,
  TextAreaField,
  TextField,
} from '..';
import { Section } from './PrimitivesDemo';

// Every layer in each of its states: plain, busy, a long body that scrolls, not dismissable, nested.
// The copy is the gallery's own.

type Open =
  | 'modal'
  | 'modalBusy'
  | 'modalLong'
  | 'modalNested'
  | 'modalCentred'
  | 'sheet'
  | 'sheetBusy'
  | 'sheetLocked'
  | 'sheetField'
  | 'panelBusy'
  | null;

const LONG = Array.from({ length: 24 }, (_, i) => ({
  label: `ردیف شمارهٔ ${i + 1}`,
  value: 'مقدار نمونه برای بلند شدن متن',
}));

// A request that takes three seconds, so "busy" can be tried: nothing closes the layer meanwhile.
function useFakeRequest(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    start: () => {
      setBusy(true);
      setTimeout(() => {
        setBusy(false);
        onDone();
      }, 3000);
    },
  };
}

function Launch({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button size="sm" variant="secondary" onPress={onPress}>
      {label}
    </Button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-muted">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function OverlaysDemo() {
  const [open, setOpen] = useState<Open>(null);
  const [inner, setInner] = useState(false);
  const [note, setNote] = useState('');
  const close = () => setOpen(null);
  const is = (name: Exclude<Open, null>) => ({
    isOpen: open === name,
    onOpenChange: (next: boolean) => {
      if (!next) close();
    },
  });
  const request = useFakeRequest(close);
  const footer = (action: string, onAction: () => void = close) => (
    <>
      <Button variant="tertiary" isDisabled={request.busy} onPress={close}>
        انصراف
      </Button>
      <Button isPending={request.busy} onPress={onAction}>
        {action}
      </Button>
    </>
  );

  return (
    <Section title="پنجره‌ها و برگه‌ها">
      <p className="text-sm text-muted text-pretty">
        روی گوشی، پنجره‌ها برگه‌ای از پایین صفحه‌اند و روی صفحهٔ بزرگ در میانه.
        دکمهٔ بازگشت دستگاه بالاترین لایه را می‌بندد؛ لایهٔ مشغول با هیچ چیز
        بسته نمی‌شود.
      </p>
      <Group title="پنجره (Modal)">
        <Launch label="ساده" onPress={() => setOpen('modal')} />
        <Launch label="مشغول" onPress={() => setOpen('modalBusy')} />
        <Launch label="متن بلند" onPress={() => setOpen('modalLong')} />
        <Launch label="تودرتو" onPress={() => setOpen('modalNested')} />
        <Launch
          label="همیشه در میانه"
          onPress={() => setOpen('modalCentred')}
        />
      </Group>
      <Group title="برگهٔ پایین (BottomSheet)">
        <Launch label="ساده" onPress={() => setOpen('sheet')} />
        <Launch label="مشغول" onPress={() => setOpen('sheetBusy')} />
        <Launch
          label="بسته نشدن با لمس بیرون"
          onPress={() => setOpen('sheetLocked')}
        />
        <Launch
          label="با فیلد و صفحه‌کلید"
          onPress={() => setOpen('sheetField')}
        />
      </Group>
      <ConfirmDemos />
      <FormDemo />
      <Group title="پنل کناری (SidePanel)">
        <Launch label="مشغول" onPress={() => setOpen('panelBusy')} />
      </Group>

      <Modal
        {...is('modal')}
        title="دعوت عضو"
        description="ایمیل عضو تازه را بنویسید؛ دعوت‌نامه برایش فرستاده می‌شود."
        footer={footer('ارسال دعوت')}
      >
        <p>بدنهٔ کوتاه پنجره.</p>
      </Modal>
      <Modal
        {...is('modalBusy')}
        isBusy={request.busy}
        title="پرداخت صورت‌حساب"
        description="پس از زدن «پرداخت»، تا پایان درخواست هیچ چیز پنجره را نمی‌بندد."
        footer={footer('پرداخت', request.start)}
      >
        <p>مبلغ ۲۵۰٬۰۰۰ تومان از کیف پول کم می‌شود.</p>
      </Modal>
      <Modal {...is('modalLong')} title="جزئیات تراکنش" footer={footer('بستن')}>
        <KeyValueList items={LONG} />
      </Modal>
      <Modal
        {...is('modalNested')}
        title="ویرایش فروشگاه"
        footer={footer('ذخیره')}
      >
        <div className="flex flex-col items-start gap-3">
          <p>این پنجره پنجرهٔ دیگری را باز می‌کند؛ بازگشت اول آن را می‌بندد.</p>
          <Button variant="secondary" onPress={() => setInner(true)}>
            باز کردن پنجرهٔ دوم
          </Button>
        </div>
        <Modal
          isOpen={inner}
          onOpenChange={setInner}
          title="پنجرهٔ دوم"
          footer={
            <Button variant="tertiary" onPress={() => setInner(false)}>
              بستن
            </Button>
          }
        >
          <p>پنجرهٔ تودرتو.</p>
        </Modal>
      </Modal>
      <Modal
        {...is('modalCentred')}
        presentation="dialog"
        size="sm"
        title="نسخهٔ تازه"
        footer={footer('باشه')}
      >
        <p>پیامی کوتاه که روی گوشی هم در میانه می‌ماند.</p>
      </Modal>

      <BottomSheet
        {...is('sheet')}
        title="روش پرداخت"
        description="یکی از روش‌های زیر را انتخاب کنید."
        footer={footer('ادامه')}
      >
        <KeyValueList items={LONG.slice(0, 6)} />
      </BottomSheet>
      <BottomSheet
        {...is('sheetBusy')}
        isBusy={request.busy}
        title="پرداخت با کیف پول"
        footer={footer('پرداخت', request.start)}
      >
        <p>
          تا پایان درخواست، نه بازگشت، نه کشیدن و نه Escape برگه را نمی‌بندد.
        </p>
      </BottomSheet>
      <BottomSheet
        {...is('sheetLocked')}
        isDismissable={false}
        title="انتقال وجه"
        description="لمس بیرون، کشیدن و Escape برگه را نمی‌بندند؛ دکمهٔ بستن و بازگشت می‌بندند."
        footer={footer('انتقال')}
      >
        <p>مبلغ و مقصد را بررسی کنید.</p>
      </BottomSheet>
      <BottomSheet
        {...is('sheetField')}
        title="یادداشت"
        footer={footer('ذخیره')}
      >
        <TextAreaField label="متن یادداشت" value={note} onChange={setNote} />
        <KeyValueList items={LONG.slice(0, 8)} />
      </BottomSheet>
      <SidePanel
        {...is('panelBusy')}
        isBusy={request.busy}
        title="تمدید سرویس"
        description="پس از زدن «تمدید»، پنل تا پایان درخواست باز می‌ماند."
        footer={footer('تمدید', request.start)}
      >
        <KeyValueList items={LONG.slice(0, 10)} />
      </SidePanel>
    </Section>
  );
}

type Confirm = 'plain' | 'impact' | 'reason' | 'phrase' | 'fails' | null;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function ConfirmDemos() {
  const [open, setOpen] = useState<Confirm>(null);
  const is = (name: Exclude<Confirm, null>) => ({
    isOpen: open === name,
    onOpenChange: (next: boolean) => {
      if (!next) setOpen(null);
    },
  });
  return (
    <>
      <Group title="تأیید (ConfirmDialog)">
        <Launch label="ساده، با انتظار" onPress={() => setOpen('plain')} />
        <Launch label="با پیامد" onPress={() => setOpen('impact')} />
        <Launch label="با دلیل" onPress={() => setOpen('reason')} />
        <Launch label="با نوشتن نام" onPress={() => setOpen('phrase')} />
        <Launch label="خطا در انجام" onPress={() => setOpen('fails')} />
      </Group>
      <ConfirmDialog
        {...is('plain')}
        title="تمدید سرویس؟"
        description="هزینهٔ تمدید از موجودی کیف پول کم می‌شود."
        confirmLabel="تمدید"
        onConfirm={() => wait(1500)}
      />
      <ConfirmDialog
        {...is('impact')}
        tone="danger"
        title="غیرفعال کردن مجوز؟"
        description="ربات تا فعال شدن دوباره پاسخ نمی‌دهد."
        impact="۱٬۲۴۰ کاربر این ربات دیگر سرویس نمی‌گیرند."
        confirmLabel="غیرفعال کن"
        onConfirm={() => wait(1500)}
      />
      <ConfirmDialog
        {...is('reason')}
        tone="danger"
        title="رد درخواست واریز؟"
        description="پذیرنده دلیل را در پیامی می‌بیند."
        reason="required"
        reasonMinLength={10}
        confirmLabel="رد درخواست"
        onConfirm={() => wait(1500)}
      />
      <ConfirmDialog
        {...is('phrase')}
        tone="danger"
        title="حذف فروشگاه؟"
        description="همهٔ لینک‌ها، صورت‌حساب‌ها و کلیدهای این فروشگاه برای همیشه پاک می‌شوند."
        impact="۳ کلید API از کار می‌افتند و ۱۸ لینک پرداخت بسته می‌شوند."
        confirmText="کتاب‌فروشی کیان"
        confirmLabel="حذف برای همیشه"
        onConfirm={() => wait(1500)}
      />
      <ConfirmDialog
        {...is('fails')}
        title="ارسال دوبارهٔ وب‌هوک؟"
        description="این نمونه همیشه شکست می‌خورد؛ پنجره برای تلاش دوباره باز می‌ماند."
        confirmLabel="ارسال"
        onConfirm={async () => {
          await wait(800);
          throw new Error('offline');
        }}
      />
    </>
  );
}

const FIELDS = ['شرح', 'مبلغ', 'حساب', 'دسته', 'تاریخ', 'یادداشت'];

// A long form on a phone: a stray press beside it asks before throwing the text away.
function FormDemo() {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [fail, setFail] = useState(false);
  const dirty = Object.values(values).some((value) => value !== '');
  return (
    <>
      <Group title="فرم در پنجره (FormDialog)">
        <Launch
          label="فرم بلند"
          onPress={() => {
            setFail(false);
            setOpen(true);
          }}
        />
        <Launch
          label="فرمی که ثبت نمی‌شود"
          onPress={() => {
            setFail(true);
            setOpen(true);
          }}
        />
      </Group>
      <FormDialog
        isOpen={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setValues({});
        }}
        title="تراکنش دستی"
        description="چیزی بنویسید و بیرون پنجره را لمس کنید: پیش از دور ریختن می‌پرسد."
        submitLabel="ثبت تراکنش"
        isDirty={dirty}
        onSubmit={async () => {
          await wait(1500);
          if (fail) throw new Error('offline');
        }}
      >
        {FIELDS.map((label) => (
          <TextField
            key={label}
            label={label}
            value={values[label] ?? ''}
            onChange={(value) =>
              setValues((all) => ({ ...all, [label]: value }))
            }
          />
        ))}
      </FormDialog>
    </>
  );
}
