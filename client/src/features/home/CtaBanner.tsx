import type { ReactNode } from 'react';
import { Button, Icon, type IconName } from '@/components/ui';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface CtaBannerProps {
  className?: string;
}

interface CtaPanel {
  icon: IconName;
  title: string;
  body: string;
  action: ReactNode;
  tone: 'primary' | 'accent';
}

export function CtaBanner({ className }: CtaBannerProps) {
  const { user, hasRole } = useAuth();

  const panels: CtaPanel[] = [
    {
      icon: 'home',
      tone: 'primary',
      title: 'Know what you can afford',
      body: 'Get a realistic monthly payment with taxes, insurance and HOA before you start touring.',
      action: (
        <Button to={ROUTES.mortgage} variant="secondary" rightIcon="chevron-right">
          Try the calculator
        </Button>
      ),
    },
    {
      icon: 'building',
      tone: 'accent',
      title: hasRole('agent') ? 'Manage your listings' : 'Are you an agent?',
      body: hasRole('agent')
        ? 'Head to your dashboard to update listings, answer inquiries and confirm tours.'
        : 'List properties, receive qualified inquiries and fill your calendar with tours. Free to get started.',
      action: hasRole('agent') ? (
        <Button to={ROUTES.listings} variant="secondary" rightIcon="chevron-right">
          Open dashboard
        </Button>
      ) : (
        <Button to={user ? ROUTES.settings : ROUTES.register} variant="secondary" rightIcon="chevron-right">
          {user ? 'Set up an agent profile' : 'Join as an agent'}
        </Button>
      ),
    },
  ];

  return (
    <section className={cn('section cta-banner', className)} aria-label="Get started">
      <div className="container cta-banner__grid">
        {panels.map((p) => (
          <div key={p.title} className={cn('cta-banner__panel', `cta-banner__panel--${p.tone}`)}>
            <span className="cta-banner__icon" aria-hidden="true">
              <Icon name={p.icon} size={28} />
            </span>
            <div className="cta-banner__text">
              <h2 className="cta-banner__title">{p.title}</h2>
              <p className="cta-banner__body">{p.body}</p>
            </div>
            <div className="cta-banner__action">{p.action}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
