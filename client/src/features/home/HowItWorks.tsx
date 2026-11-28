import { Icon, type IconName } from '@/components/ui';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface HowItWorksStep {
  icon: IconName;
  title: string;
  body: string;
}

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    icon: 'search',
    title: 'Search your way',
    body: 'Filter by price, beds, amenities or draw on the map. Save a search and we will alert you to new matches.',
  },
  {
    icon: 'compare',
    title: 'Compare the shortlist',
    body: 'Put up to four homes side by side to see price per square foot, size, age and features at a glance.',
  },
  {
    icon: 'calendar',
    title: 'Book a tour',
    body: "Pick a time from the agent's live calendar, in person or on video, and get a confirmation in minutes.",
  },
  {
    icon: 'home',
    title: 'Make it yours',
    body: 'Estimate your monthly payment, message the agent, and move forward with confidence.',
  },
];

export interface HowItWorksProps {
  steps?: HowItWorksStep[];
  className?: string;
}

export function HowItWorks({ steps = HOW_IT_WORKS_STEPS, className }: HowItWorksProps) {
  return (
    <section className={cn('section home-section how-it-works', className)} aria-labelledby="how-title">
      <div className="container">
        <div className="home-section__header home-section__header--center">
          <div>
            <span className="home-section__eyebrow">How it works</span>
            <h2 id="how-title" className="home-section__title">
              From first search to front door
            </h2>
          </div>
        </div>
        <ol className="how-it-works__steps">
          {steps.map((s, i) => (
            <li key={s.title} className="how-it-works__step">
              <span className="how-it-works__icon" aria-hidden="true">
                <Icon name={s.icon} size={24} />
                <span className="how-it-works__number">{i + 1}</span>
              </span>
              <h3 className="how-it-works__title">{s.title}</h3>
              <p className="how-it-works__body">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
