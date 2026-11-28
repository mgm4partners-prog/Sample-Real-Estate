import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import type { User } from '@shared/types';
import { ACCEPTED_IMAGE_TYPES, api, getErrorMessage, getFieldErrors, isApiError, type AgentProfileInput } from '@/api';
import { Avatar, Badge, Button, Card, CardBody, CardHeader, Input, RadioGroup, Skeleton, TextArea } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { passwordStrength, validate, validators } from '@/utils/validation';
import { ROLE_LABELS } from '@/utils/labels';
import { formatDate } from '@/utils/format';
import { cn } from '@/utils/classNames';

type Errors<V> = Partial<Record<keyof V, string>>;

// ---------------------------------------------------------------------------------------------
// Profile + avatar
// ---------------------------------------------------------------------------------------------

interface ProfileValues {
  name: string;
  email: string;
  phone: string;
  bio: string;
}

const toProfileValues = (u: User): ProfileValues => ({
  name: u.name,
  email: u.email,
  phone: u.phone ?? '',
  bio: u.bio ?? '',
});

function ProfileSection({ user }: { user: User }) {
  const { updateUser } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState<ProfileValues>(() => toProfileValues(user));
  const [errors, setErrors] = useState<Errors<ProfileValues>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setValues(toProfileValues(user)), [user]);

  const dirty = JSON.stringify(values) !== JSON.stringify(toProfileValues(user));

  const set = (field: keyof ProfileValues) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(values, {
      name: [validators.required('Name is required'), validators.minLength(2), validators.maxLength(80)],
      email: [validators.required('Email is required'), validators.email()],
      phone: [validators.phone()],
      bio: [validators.maxLength(1000)],
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    try {
      await updateUser({
        name: values.name.trim(),
        email: values.email.trim(),
        phone: values.phone.trim() || null,
        bio: values.bio.trim() || null,
      });
      toast.success('Profile updated');
    } catch (err) {
      setErrors(getFieldErrors(err) as Errors<ProfileValues>);
      toast.error(getErrorMessage(err, 'Could not save your profile'));
    } finally {
      setSaving(false);
    }
  };

  const onAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await api.uploads.image(file);
      await updateUser({ avatarUrl: url });
      toast.success('Photo updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not upload the photo'));
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    setUploading(true);
    try {
      await updateUser({ avatarUrl: null });
      toast.success('Photo removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="card-title">Profile</h2>
        <p className="text-sm text-muted">This is how you appear to agents and buyers.</p>
      </CardHeader>
      <CardBody>
        <div className="settings-avatar">
          <Avatar src={user.avatarUrl ?? undefined} name={user.name} size="xl" />
          <div className="stack stack--sm">
            <div className="cluster">
              <Button size="sm" variant="secondary" leftIcon="upload" loading={uploading} onClick={() => fileRef.current?.click()}>
                {user.avatarUrl ? 'Change photo' : 'Upload photo'}
              </Button>
              {user.avatarUrl && (
                <Button size="sm" variant="ghost" onClick={removeAvatar} disabled={uploading}>Remove</Button>
              )}
            </div>
            <p className="text-xs text-muted">Square JPEG, PNG or WebP, up to 10 MB.</p>
            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(',')} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onAvatar} />
          </div>
          <div className="settings-avatar__meta">
            <Badge variant="primary">{ROLE_LABELS[user.role]}</Badge>
            <span className="text-xs text-muted">Member since {formatDate(user.createdAt, { month: 'long', year: 'numeric' })}</span>
          </div>
        </div>

        <form className="settings-form" onSubmit={submit} noValidate>
          <div className="settings-form__row">
            <Input label="Full name" value={values.name} onChange={set('name')} error={errors.name} autoComplete="name" required />
            <Input label="Email" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="email" required />
          </div>
          <Input label="Phone" type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} autoComplete="tel" hint="Optional. Shown to agents you contact." />
          <TextArea label="About you" value={values.bio} onChange={set('bio')} error={errors.bio} rows={4} maxLength={1000} showCount />
          <div className="settings-form__actions">
            <Button type="button" variant="ghost" disabled={!dirty || saving} onClick={() => { setValues(toProfileValues(user)); setErrors({}); }}>
              Reset
            </Button>
            <Button type="submit" loading={saving} disabled={!dirty}>Save profile</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Password
// ---------------------------------------------------------------------------------------------

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const EMPTY_PASSWORDS: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };

function PasswordSection() {
  const toast = useToast();
  const [values, setValues] = useState<PasswordValues>(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState<Errors<PasswordValues>>({});
  const [saving, setSaving] = useState(false);
  const [show, setShow] = useState(false);
  const strength = passwordStrength(values.newPassword);

  const set = (field: keyof PasswordValues) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(values, {
      currentPassword: [validators.required('Enter your current password')],
      newPassword: [validators.required('Choose a new password'), validators.password()],
      confirmPassword: [validators.required('Confirm the new password'), validators.matches('newPassword', 'the new password')],
    });
    if (!errs.newPassword && values.newPassword && values.newPassword === values.currentPassword) {
      errs.newPassword = 'Choose a password you haven’t used here';
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    try {
      await api.users.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      setValues(EMPTY_PASSWORDS);
      toast.success('Password changed');
    } catch (err) {
      if (isApiError(err) && (err.status === 400 || err.status === 401 || err.status === 403)) {
        setErrors({ currentPassword: 'Current password is incorrect', ...(getFieldErrors(err) as Errors<PasswordValues>) });
      }
      toast.error(getErrorMessage(err, 'Could not change password'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="card-title">Password</h2>
        <p className="text-sm text-muted">Use at least 8 characters with letters and numbers.</p>
      </CardHeader>
      <CardBody>
        <form className="settings-form" onSubmit={submit} noValidate>
          <Input label="Current password" type={show ? 'text' : 'password'} value={values.currentPassword} onChange={set('currentPassword')}
            error={errors.currentPassword} autoComplete="current-password" />
          <div className="settings-form__row">
            <Input label="New password" type={show ? 'text' : 'password'} value={values.newPassword} onChange={set('newPassword')}
              error={errors.newPassword} autoComplete="new-password" />
            <Input label="Confirm new password" type={show ? 'text' : 'password'} value={values.confirmPassword} onChange={set('confirmPassword')}
              error={errors.confirmPassword} autoComplete="new-password" />
          </div>
          {values.newPassword && (
            <div className="password-meter" aria-live="polite">
              <div className="password-meter__bars" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={cn('password-meter__bar', i <= strength.score && `password-meter__bar--${strength.score}`)} />
                ))}
              </div>
              <span className="text-xs">Strength: {strength.label}</span>
            </div>
          )}
          <div className="settings-form__actions">
            <label className="text-sm settings-form__show">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
            </label>
            <Button type="submit" loading={saving}>Change password</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Agent profile
// ---------------------------------------------------------------------------------------------

interface AgentValues {
  agencyName: string;
  licenseNumber: string;
  yearsExperience: string;
  specialties: string[];
  serviceAreas: string[];
}

const EMPTY_AGENT: AgentValues = { agencyName: '', licenseNumber: '', yearsExperience: '', specialties: [], serviceAreas: [] };

function TagInput({
  label,
  values,
  onChange,
  placeholder,
  error,
  max = 12,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  error?: string;
  max?: number;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim().replace(/,$/, '');
    if (!v) return;
    if (!values.some((x) => x.toLowerCase() === v.toLowerCase()) && values.length < max) onChange([...values, v]);
    setDraft('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  return (
    <div className="tag-input">
      <Input
        label={label}
        value={draft}
        placeholder={placeholder}
        error={error}
        hint={`Press Enter to add · ${values.length}/${max}`}
        onChange={(e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={add}
      />
      {values.length > 0 && (
        <ul className="tag-input__tags">
          {values.map((v) => (
            <li key={v}>
              <button type="button" className="chip chip--active" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`}>
                {v} ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AgentProfileSection({ user }: { user: User }) {
  const toast = useToast();
  const [values, setValues] = useState<AgentValues>(EMPTY_AGENT);
  const [errors, setErrors] = useState<Partial<Record<keyof AgentValues, string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verified, setVerified] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // There is no "GET /agents/me"; agent profiles are addressable by the owner's user id.
    api.agents
      .get(user.id, controller.signal)
      .then((p) => {
        setValues({
          agencyName: p.agencyName,
          licenseNumber: p.licenseNumber,
          yearsExperience: String(p.yearsExperience),
          specialties: p.specialties,
          serviceAreas: p.serviceAreas,
        });
        setVerified(p.verified);
      })
      .catch(() => {
        /* No profile yet: start from an empty form. */
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Partial<Record<keyof AgentValues, string>> = {};
    if (!values.agencyName.trim()) errs.agencyName = 'Agency name is required';
    if (!values.licenseNumber.trim()) errs.licenseNumber = 'License number is required';
    else if (!/^[A-Za-z0-9-]{4,20}$/.test(values.licenseNumber.trim())) errs.licenseNumber = 'Use 4–20 letters, numbers or dashes';
    const years = Number(values.yearsExperience);
    if (values.yearsExperience.trim() === '' || !Number.isInteger(years) || years < 0 || years > 70) {
      errs.yearsExperience = 'Enter whole years between 0 and 70';
    }
    if (values.serviceAreas.length === 0) errs.serviceAreas = 'Add at least one service area';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const input: AgentProfileInput = {
      agencyName: values.agencyName.trim(),
      licenseNumber: values.licenseNumber.trim().toUpperCase(),
      yearsExperience: years,
      specialties: values.specialties,
      serviceAreas: values.serviceAreas,
    };
    setSaving(true);
    try {
      const saved = await api.agents.upsertProfile(input);
      setVerified(saved.verified);
      toast.success(saved.verified ? 'Agent profile saved' : 'Agent profile saved. Verification is pending review.');
    } catch (err) {
      setErrors(getFieldErrors(err) as Partial<Record<keyof AgentValues, string>>);
      toast.error(getErrorMessage(err, 'Could not save your agent profile'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="card-title-row">
          <div>
            <h2 className="card-title">Agent profile</h2>
            <p className="text-sm text-muted">Shown on your public agent page and on your listings.</p>
          </div>
          {verified !== null && (
            <Badge variant={verified ? 'success' : 'warning'} dot>{verified ? 'Verified' : 'Pending verification'}</Badge>
          )}
        </div>
      </CardHeader>
      <CardBody>
        {loading ? (
          <Skeleton lines={5} />
        ) : (
          <form className="settings-form" onSubmit={submit} noValidate>
            <div className="settings-form__row">
              <Input label="Agency / brokerage" value={values.agencyName} error={errors.agencyName}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, agencyName: e.target.value }))} />
              <Input label="License number" value={values.licenseNumber} error={errors.licenseNumber}
                hint="Changing it resets verification." className="font-mono"
                onChange={(e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, licenseNumber: e.target.value }))} />
            </div>
            <Input label="Years of experience" type="number" min={0} max={70} value={values.yearsExperience} error={errors.yearsExperience}
              className="settings-form__narrow"
              onChange={(e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, yearsExperience: e.target.value }))} />
            <TagInput label="Specialties" placeholder="e.g. First-time buyers" values={values.specialties}
              onChange={(specialties) => setValues((v) => ({ ...v, specialties }))} error={errors.specialties} />
            <TagInput label="Service areas" placeholder="e.g. Springfield" values={values.serviceAreas}
              onChange={(serviceAreas) => setValues((v) => ({ ...v, serviceAreas }))} error={errors.serviceAreas} max={20} />
            <div className="settings-form__actions">
              <Button type="submit" loading={saving}>Save agent profile</Button>
            </div>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------------------------------

function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  return (
    <Card>
      <CardHeader>
        <h2 className="card-title">Appearance</h2>
      </CardHeader>
      <CardBody>
        <RadioGroup
          name="theme"
          label="Theme"
          direction="row"
          value={preference}
          onChange={(v: string) => setPreference(v as typeof preference)}
          options={[
            { value: 'system', label: 'System', description: 'Match your device' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </CardBody>
    </Card>
  );
}

export default function ProfileSettingsPage() {
  const { user, hasRole } = useAuth();
  if (!user) return null;
  return (
    <PageContainer title="Settings" subtitle="Manage your profile, security and preferences" size="md">
      <div className="settings-page">
        <ProfileSection user={user} />
        {hasRole('agent') && <AgentProfileSection user={user} />}
        <PasswordSection />
        <AppearanceSection />
      </div>
    </PageContainer>
  );
}
