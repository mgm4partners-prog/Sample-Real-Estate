import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api';
import { getErrorMessage, isApiError } from '@/api/http';
import { useForm } from '@/hooks/useForm';
import { Button, Input } from '@/components/ui';
import { AuthCard, FormAlert } from '@/components/layout/AuthCard';
import { validate, validators } from '@/utils/validation';
import { ROUTES } from '@/routes';

interface Values {
  email: string;
}

const schema = { email: [validators.required('Enter your email address'), validators.email()] };

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<Values>({
    initialValues: { email: '' },
    validate: (v) => validate(v, schema),
    onSubmit: async ({ email }): Promise<void> => {
      setFormError(null);
      try {
        await api.auth.forgotPassword(email.trim());
        setSentTo(email.trim());
      } catch (e) {
        // Don't reveal whether an account exists: a 404 is treated like success.
        if (isApiError(e) && e.status === 404) setSentTo(email.trim());
        else setFormError(getErrorMessage(e));
      }
    },
  });

  if (sentTo) {
    return (
      <AuthCard
        title="Check your email"
        icon="mail"
        subtitle={
          <>
            If an account exists for <strong>{sentTo}</strong>, we've sent a link to reset your password. The link expires
            in one hour.
          </>
        }
        footer={<Link to={ROUTES.login()}>Back to sign in</Link>}
      >
        <div className="stack">
          <FormAlert variant="info">Didn't get it? Check your spam folder, or try again in a few minutes.</FormAlert>
          <Button
            variant="outline"
            fullWidth
            onClick={() => {
              setSentTo(null);
              form.reset({ email: sentTo });
            }}
          >
            Use a different email
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="Enter the email you signed up with and we'll send you a reset link."
      icon="mail"
      footer={
        <>
          Remembered it? <Link to={ROUTES.login()}>Sign in</Link>
        </>
      }
    >
      <form className="stack" onSubmit={form.handleSubmit} noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          leftIcon="mail"
          autoFocus
          required
          {...form.fieldProps('email')}
        />
        <Button type="submit" fullWidth size="lg" loading={form.submitting}>
          Send reset link
        </Button>
      </form>
    </AuthCard>
  );
}
