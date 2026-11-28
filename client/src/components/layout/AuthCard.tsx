import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { ROUTES } from '@/routes';

export interface AuthCardProps {
  title: string;
  subtitle?: ReactNode;
  icon?: IconName;
  footer?: ReactNode;
  children: ReactNode;
}

/** Centered card used by the sign-in / sign-up / password pages. */
export function AuthCard({ title, subtitle, icon = 'home', footer, children }: AuthCardProps) {
  useDocumentTitle(title);
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-card__head">
          <Link to={ROUTES.home} className="auth-card__logo" aria-label="EstateHub home">
            <Icon name={icon} size={26} />
          </Link>
          <h1 className="auth-card__title">{title}</h1>
          {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
        </div>
        {children}
        {footer && <div className="auth-card__footer">{footer}</div>}
      </div>
    </div>
  );
}

/** Inline banner for form-level errors / notices. */
export function FormAlert({
  variant = 'danger',
  children,
}: {
  variant?: 'danger' | 'success' | 'info' | 'warning';
  children: ReactNode;
}) {
  if (!children) return null;
  return (
    <div className={`form-alert form-alert--${variant}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <Icon name={variant === 'success' ? 'check' : variant === 'info' ? 'info' : 'alert'} size={18} />
      <div>{children}</div>
    </div>
  );
}
