import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/utils/classNames';
import { Icon } from '@/components/ui/Icon';

export interface Breadcrumb {
  label: ReactNode;
  to?: string;
}

export interface PageContainerProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: Breadcrumb[];
  size?: 'sm' | 'md' | 'lg' | 'full';
  /** Defaults to `title` when it is a string. */
  documentTitle?: string;
  className?: string;
  children?: ReactNode;
  /** Render without the default vertical section padding (e.g. full-bleed hero pages). */
  flush?: boolean;
}

export function Breadcrumbs({ items }: { items: Breadcrumb[] }) {
  if (items.length === 0) return null;
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol className="breadcrumbs__list">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <Fragment key={i}>
              <li className="breadcrumbs__item">
                {item.to && !last ? (
                  <Link to={item.to} className="breadcrumbs__link">
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current={last ? 'page' : undefined}>{item.label}</span>
                )}
              </li>
              {!last && (
                <li className="breadcrumbs__sep" aria-hidden="true">
                  <Icon name="chevron-right" size={14} />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageContainer({
  title,
  subtitle,
  actions,
  breadcrumbs,
  size = 'lg',
  documentTitle,
  className,
  children,
  flush,
}: PageContainerProps) {
  useDocumentTitle(documentTitle ?? (typeof title === 'string' ? title : undefined));
  const hasHeader = Boolean(title || subtitle || actions);
  return (
    <div className={cn('page', `page--${size}`, { 'page--flush': flush }, className)}>
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      {hasHeader && (
        <header className="page__header">
          <div className="page__heading">
            {title && <h1 className="page__title">{title}</h1>}
            {subtitle && <p className="page__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="page__actions">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}
