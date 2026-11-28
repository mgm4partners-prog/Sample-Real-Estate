import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/api';
import { getErrorMessage, getFieldErrors, isApiError } from '@/api/http';
import { useToast } from '@/context/ToastContext';
import { useForm } from '@/hooks/useForm';
import { Button, EmptyState, PasswordInput } from '@/components/ui';
import { AuthCard, FormAlert } from '@/components/layout/AuthCard';
import { validate, validators, type Validator } from '@/utils/validation';
import { ROUTES } from '@/routes';

interface Values {
  password: string;
  confirmPassword: string;
}

const schema: Partial<Record<keyof Values, Validator<Values>[]>> = {
  password: [validators.required('Choose a new password'), validators.password()],
  confirmPassword: [validators.required('Confirm your new password'), validators.matches('password', 'password')],
};

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);

  const form = useForm<Values>({
    initialValues: { password: '', confirmPassword: '' },
    validate: (v) => validate(v, schema),
    onSubmit: async ({ password }): Promise<void> => {
      setFormError(null);
      try {
        await api.auth.resetPassword(token, password);
        toast.success('Your password has been updated. Sign in with your new password.', 'Password reset');
        navigate(ROUTES.login(), { replace: true });
      } catch (e) {
        const fieldErrors = getFieldErrors(e);
        if (fieldErrors.password) {
          form.setErrors({ password: fieldErrors.password });
        } else if (isApiError(e) && (e.status === 400 || e.status === 401 || e.status === 404 || e.status === 410)) {
          setTokenInvalid(true);
        } else {
          setFormError(getErrorMessage(e));
        }
      }
    },
  });

  if (!token || tokenInvalid) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <EmptyState
            icon="alert"
            title={token ? 'This reset link has expired' : 'Reset link missing'}
            description={
              token
                ? 'Password reset links can only be used once and expire after an hour. Request a new one to continue.'
                : 'Open the link from your password reset email, or request a new one.'
            }
            action={<Button to={ROUTES.forgotPassword}>Request a new link</Button>}
          />
        </div>
      </div>
    );
  }

  return (
    <AuthCard
      title="Set a new password"
      subtitle="Choose a strong password you don't use anywhere else."
      icon="settings"
      footer={<Link to={ROUTES.login()}>Back to sign in</Link>}
    >
      <form className="stack" onSubmit={form.handleSubmit} noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          autoFocus
          required
          hint="At least 8 characters, with letters and numbers."
          {...form.fieldProps('password')}
        />
        <PasswordInput label="Confirm new password" autoComplete="new-password" required {...form.fieldProps('confirmPassword')} />
        <Button type="submit" fullWidth size="lg" loading={form.submitting}>
          Update password
        </Button>
      </form>
    </AuthCard>
  );
}
