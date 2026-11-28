import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { getErrorMessage, getFieldErrors, isApiError } from '@/api/http';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useForm } from '@/hooks/useForm';
import { Button, Input, PageLoader, PasswordInput } from '@/components/ui';
import { AuthCard, FormAlert } from '@/components/layout/AuthCard';
import { validate, validators } from '@/utils/validation';
import { ROUTES, safeRedirect } from '@/routes';

interface LoginValues {
  email: string;
  password: string;
}

const schema = {
  email: [validators.required('Enter your email address'), validators.email()],
  password: [validators.required('Enter your password')],
};

export default function LoginPage() {
  const { login, user, loading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);

  const stateFrom = (location.state as { from?: string } | null)?.from;
  const redirectTo = safeRedirect(searchParams.get('redirect') ?? stateFrom, ROUTES.home);

  const form = useForm<LoginValues>({
    initialValues: { email: '', password: '' },
    validate: (v) => validate(v, schema),
    onSubmit: async (values): Promise<void> => {
      setFormError(null);
      try {
        const signedIn = await login(values.email, values.password);
        toast.success(`Welcome back, ${signedIn.name.split(' ')[0]}!`);
        navigate(redirectTo, { replace: true });
      } catch (e) {
        const fieldErrors = getFieldErrors(e);
        if (Object.keys(fieldErrors).length) form.setErrors(fieldErrors);
        if (isApiError(e) && (e.status === 401 || e.status === 400) && !Object.keys(fieldErrors).length) {
          setFormError('That email and password combination is incorrect.');
        } else if (isApiError(e) && e.status === 429) {
          setFormError('Too many sign-in attempts. Please wait a minute and try again.');
        } else if (!Object.keys(fieldErrors).length) {
          setFormError(getErrorMessage(e));
        }
        form.setValue('password', '');
      }
    },
  });

  if (loading) return <PageLoader />;
  // Already signed in (e.g. opened /login from a bookmark): go where they were headed.
  if (user && !form.submitting) return <Navigate to={redirectTo} replace />;

  return (
    <AuthCard
      title="Sign in to EstateHub"
      subtitle="Save homes, message agents and track your searches."
      footer={
        <>
          New to EstateHub?{' '}
          <Link to={ROUTES.register} state={{ from: redirectTo }}>
            Create an account
          </Link>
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
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          required
          labelAside={<Link to={ROUTES.forgotPassword}>Forgot password?</Link>}
          {...form.fieldProps('password')}
        />
        <Button type="submit" fullWidth size="lg" loading={form.submitting}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
