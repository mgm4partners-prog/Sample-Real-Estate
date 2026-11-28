import { useMemo, useState } from 'react';
import type { Inquiry, Property } from '@shared';
import { api } from '@/api';
import { getErrorMessage, getFieldErrors } from '@/api/http';
import { Button, Checkbox, Icon, Input, TextArea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useForm, type FormErrors } from '@/hooks';
import { cn } from '@/utils/classNames';
import { validate, validators } from '@/utils/validation';
import '@/styles/features.css';

export interface InquiryFormProps {
  property: Pick<Property, 'id' | 'title'>;
  /** Shown in the heading ("Ask Jordan a question"). */
  agentName?: string;
  /** Called once the inquiry was accepted by the server. */
  onSubmitted?: (inquiry: Inquiry) => void;
  /** Hide the heading and quick-message chips (e.g. inside a modal). */
  compact?: boolean;
  className?: string;
  id?: string;
}

export interface InquiryValues {
  name: string;
  email: string;
  phone: string;
  message: string;
  consent: boolean;
}

export const INQUIRY_MESSAGE_MAX = 1000;
export const INQUIRY_MESSAGE_MIN = 10;

/** Quick-start messages the user can drop into the textarea with one click. */
export function quickMessages(title: string): Array<{ id: string; label: string; text: string }> {
  return [
    {
      id: 'info',
      label: 'Request info',
      text: `Hi, I'm interested in "${title}". Could you send me more details about the property?`,
    },
    {
      id: 'tour',
      label: 'Ask about a tour',
      text: `Hello, I'd like to see "${title}" in person. What times are available this week?`,
    },
    {
      id: 'price',
      label: 'Price & terms',
      text: `Hi, is the price on "${title}" negotiable? I'd also like to know about HOA fees and closing costs.`,
    },
    {
      id: 'neighborhood',
      label: 'Neighborhood',
      text: `Hi, could you tell me more about the neighborhood around "${title}" (schools, transit, shops)?`,
    },
  ];
}

export function validateInquiry(values: InquiryValues): FormErrors<InquiryValues> {
  const errors = validate(values, {
    name: [validators.required('Please enter your name'), validators.minLength(2), validators.maxLength(80)],
    email: [validators.required('Please enter your email'), validators.email()],
    phone: [validators.phone()],
    message: [
      validators.required('Please write a short message'),
      validators.minLength(INQUIRY_MESSAGE_MIN, `Messages need at least ${INQUIRY_MESSAGE_MIN} characters`),
      validators.maxLength(INQUIRY_MESSAGE_MAX),
    ],
  });
  if (!values.consent) errors.consent = 'Please agree to be contacted about this property';
  return errors;
}

export function InquiryForm({ property, agentName, onSubmitted, compact = false, className, id }: InquiryFormProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [sent, setSent] = useState<Inquiry | null>(null);
  const templates = useMemo(() => quickMessages(property.title), [property.title]);

  const initialValues = useMemo<InquiryValues>(
    () => ({
      name: user?.name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      message: templates[0].text,
      consent: true,
    }),
    [user?.name, user?.email, user?.phone, templates],
  );

  const form = useForm<InquiryValues>({
    initialValues,
    validate: validateInquiry,
    onSubmit: async (values) => {
      try {
        const inquiry = await api.inquiries.create({
          propertyId: property.id,
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim() || undefined,
          message: values.message.trim(),
        });
        setSent(inquiry);
        toast.success(`${agentName ?? 'The agent'} will get back to you shortly.`, 'Message sent');
        onSubmitted?.(inquiry);
      } catch (e) {
        const fieldErrors = getFieldErrors(e);
        if (Object.keys(fieldErrors).length > 0) form.setErrors(fieldErrors as FormErrors<InquiryValues>);
        toast.error(getErrorMessage(e, 'We could not send your message. Please try again.'));
      }
    },
  });

  if (sent) {
    return (
      <div className={cn('inquiry-form inquiry-form--sent', className)} id={id} role="status">
        <span className="inquiry-form__success-icon">
          <Icon name="check" size={28} />
        </span>
        <h3 className="inquiry-form__title">Message sent</h3>
        <p className="text-muted text-sm">
          We forwarded your message to {agentName ?? 'the listing agent'}. A copy of the details was sent to{' '}
          <strong>{sent.email}</strong>.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSent(null);
            form.reset({ ...initialValues, message: '' });
          }}
        >
          Send another message
        </Button>
      </div>
    );
  }

  const activeTemplate = templates.find((t) => t.text === form.values.message)?.id;

  return (
    <form
      id={id}
      className={cn('inquiry-form', { 'inquiry-form--compact': compact }, className)}
      onSubmit={form.handleSubmit}
      noValidate
      aria-label={`Contact ${agentName ?? 'agent'} about ${property.title}`}
    >
      {!compact && (
        <div className="inquiry-form__header">
          <h3 className="inquiry-form__title">{agentName ? `Ask ${agentName.split(' ')[0]} a question` : 'Request information'}</h3>
          <p className="text-muted text-sm">Typically replies within a few hours.</p>
        </div>
      )}

      {!compact && (
        <div className="inquiry-form__templates" role="group" aria-label="Quick messages">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className={cn('chip', { 'chip--active': activeTemplate === t.id })}
              aria-pressed={activeTemplate === t.id}
              onClick={() => form.setValue('message', t.text)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <Input label="Full name" autoComplete="name" required {...form.fieldProps('name')} />
      <div className="inquiry-form__row">
        <Input label="Email" type="email" autoComplete="email" required {...form.fieldProps('email')} />
        <Input label="Phone" type="tel" autoComplete="tel" hint="Optional" {...form.fieldProps('phone')} />
      </div>
      <TextArea
        label="Message"
        rows={compact ? 3 : 4}
        maxLength={INQUIRY_MESSAGE_MAX}
        showCount
        required
        {...form.fieldProps('message')}
      />
      <Checkbox
        name="consent"
        checked={form.values.consent}
        onChange={form.handleChange}
        onBlur={form.handleBlur}
        label="I agree to be contacted about this property"
        description="We never share your details with anyone other than the listing agent."
      />
      {form.touched.consent && form.errors.consent && (
        <p className="field__error" role="alert">
          {form.errors.consent}
        </p>
      )}
      <Button type="submit" fullWidth loading={form.submitting} leftIcon="mail">
        Send message
      </Button>
    </form>
  );
}
