import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getErrorMessage, getFieldErrors, isApiError } from '@/api/http';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useForm } from '@/hooks/useForm';
import { Button, Checkbox, Input, PageLoader, PasswordInput, RadioGroup } from '@/components/ui';
import { AuthCard, FormAlert } from '@/components/layout/AuthCard';
import { passwordStrength, validate, validators, type Validator } from '@/utils/validation';
import { cn } from '@/utils/classNames';
import { ROUTES, safeRedirect } from '@/routes';

type SignupRole = 'buyer' | 'agent';

interface RegisterValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: SignupRole;
  acceptTerms: boolean;
}

const ROLE_OPTIONS = [
  { value: 'buyer' as const, label: "I'm looking for a home", description: 'Search, save favorites and book viewings.' },
  { value: 'agent' as const, label: "I'm a real estate agent", description: 'List properties and manage inquiries.' },
];

const schema: Partial<Record<keyof RegisterValues, Validator<RegisterValues>[]>> = {
  name: [validators.required('Enter your name'), validators.minLength(2), validators.maxLength(80)],
  email: [validators.required('Enter your email address'), validators.email()],
  password: [validators.required('Choose a password'), validators.password()],
  confirmPassword: [validators.required('Confirm your password'), validators.matches('password', 'password')],
  acceptTerms: [validators.required('You must accept the terms to continue')],
};

const STRENGTH_CLASS = ['is-0', 'is-1', 'is-2', 'is-3', 'is-4'];

function PasswordMeter({ password }: { password: string }) {
  if (!password) return null;
  const s = passwordStrength(password);
  const tips: string[] = [];
  if (!s.checks.length) tips.push('8+ characters');
  if (!s.checks.number) tips.push('a number');
  if (!s.checks.uppercase) tips.push('an uppercase letter');
  if (!s.checks.symbol) tips.push('a symbol');
  return (
    <div className="password-meter" aria-live="polite">
      <div className={cn('password-meter__bar', STRENGTH_CLASS[s.score])} aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('password-meter__seg', { 'is-on': s.score >= i })} />
        ))}
      </div>
      <span className="password-meter__label">
        Strength: <strong>{s.label}</strong>
        {tips.length > 0 && s.score < 4 && <span className="text-subtle"> · add {tips.slice(0, 2).join(' and ')}</span>}
      </span>
    </div>
  );
}

export default function RegisterPage() {
  const { register, user, loading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const from = safeRedirect((location.state as { from?: string } | null)?.from, ROUTES.dashboard);

  const form = useForm<RegisterValues>({
    initialValues: { name: '', email: '', password: '', confirmPassword: '', role: 'buyer', acceptTerms: false },
    validate: (v) => validate(v, schema),
    onSubmit: async (values): Promise<void> => {
      setFormError(null);
      try {
        const created = await register({
          name: values.name,
          email: values.email,
          password: values.password,
          role: values.role,
        });
        toast.success(`Welcome to EstateHub, ${created.name.split(' ')[0]}!`, 'Account created');
        // New agents go straight to their profile so they can add licence details.
        navigate(created.role === 'agent' ? ROUTES.settings : from, { replace: true });
      } catch (e) {
        const fieldErrors = getFieldErrors(e);
        if (isApiError(e) && e.status === 409) {
          form.setErrors({ email: 'An account with this email already exists.' });
        } else if (Object.keys(fieldErrors).length) {
          form.setErrors(fieldErrors);
        } else {
          setFormError(getErrorMessage(e));
        }
      }
    },
  });

  if (loading) return <PageLoader />;
  if (user && !form.submitting) return <Navigate to={ROUTES.dashboard} replace />;

  const termsError = form.touched.acceptTerms ? form.errors.acceptTerms : undefined;

  return (
    <AuthCard
      title="Create your account"
      subtitle="It's free and takes less than a minute."
      icon="user"
      footer={
        <>
          Already have an account? <Link to={ROUTES.login()}>Sign in</Link>
        </>
      }
    >
      <form className="stack" onSubmit={form.handleSubmit} noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <RadioGroup
          name="role"
          label="I am joining as"
          variant="cards"
          options={ROLE_OPTIONS}
          value={form.values.role}
          onChange={(role) => form.setValue('role', role)}
        />
        <Input label="Full name" autoComplete="name" leftIcon="user" required {...form.fieldProps('name')} />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          leftIcon="mail"
          required
          {...form.fieldProps('email')}
        />
        <div>
          <PasswordInput
            label="Password"
            autoComplete="new-password"
            required
            hint="At least 8 characters, with letters and numbers."
            {...form.fieldProps('password')}
          />
          <PasswordMeter password={form.values.password} />
        </div>
        <PasswordInput
          label="Confirm password"
          autoComplete="new-password"
          required
          {...form.fieldProps('confirmPassword')}
        />
        <Checkbox
          name="acceptTerms"
          checked={form.values.acceptTerms}
          onChange={form.handleChange}
          onBlur={form.handleBlur}
          error={termsError}
          label="I agree to the Terms of Service and Privacy Policy"
        />
        <Button type="submit" fullWidth size="lg" loading={form.submitting}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
