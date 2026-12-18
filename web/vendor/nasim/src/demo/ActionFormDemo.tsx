import { useActionState } from 'react';
import {
  ActionForm,
  AmountField,
  CheckboxField,
  CodeField,
  DateField,
  FileField,
  PhoneField,
  SubmitButton,
  TextField,
  toast,
} from '..';

// A form with no form library, as a server action posts it: the browser checks each field and the
// action answers with errors by name. Its copy lives here, as the gallery's does.
type Answer = { errors?: Record<string, string>; message?: string };

async function register(_previous: Answer, data: FormData): Promise<Answer> {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (data.get('shop') === 'نسیم')
    return { errors: { shop: 'این نام پیش‌تر گرفته شده است.' } };
  if (data.get('mobile') === '+989120000000')
    return { message: 'سرویس پیامک در دسترس نیست؛ کمی بعد دوباره تلاش کنید.' };
  toast.success('ثبت شد');
  return {};
}

export function ActionFormDemo() {
  const [answer, dispatch, isPending] = useActionState(register, {});
  return (
    <div className="flex max-w-md flex-col gap-4 rounded-3xl bg-surface p-4 shadow-surface">
      <p className="text-sm text-muted">
        بدون کتابخانهٔ فرم، با FormData: نام «نسیم» خطای سرور روی فیلد می‌گیرد و
        شمارهٔ ۰۹۱۲۰۰۰۰۰۰۰ خطای کل فرم را.
      </p>
      <ActionForm
        action={dispatch}
        isPending={isPending}
        errors={answer.errors}
        formError={answer.message}
        className="flex flex-col gap-4"
        aria-label="ثبت فروشگاه بدون کتابخانهٔ فرم"
      >
        <TextField
          name="shop"
          label="نام فروشگاه"
          isRequired
          minLength={3}
          description="دست‌کم سه نویسه."
        />
        <TextField name="site" label="نشانی وب" type="url" dir="ltr" />
        <AmountField
          name="deposit"
          label="پیش‌پرداخت"
          unit="rial"
          minValue={0}
          isRequired
        />
        <PhoneField name="mobile" label="شمارهٔ همراه" isRequired />
        <CodeField name="code" label="کد دعوت" length={5} />
        <DateField
          name="opened"
          label="تاریخ گشایش"
          minValue="2020-03-20"
          maxValue="2026-11-28"
        />
        <FileField
          name="license"
          label="پروانهٔ کسب"
          acceptedTypes={['application/pdf']}
          maxSize={2 * 1024 * 1024}
          isRequired
        />
        <CheckboxField
          name="agree"
          label="درستی اطلاعات را تأیید می‌کنم"
          isRequired
        />
        <SubmitButton>ثبت فروشگاه</SubmitButton>
      </ActionForm>
    </div>
  );
}
