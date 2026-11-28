import { PageContainer } from '@/components/layout';
import { CityShowcase, CtaBanner, FeaturedListings, Hero, HowItWorks, StatsBand, Testimonials } from '@/features/home';
import { CompareTray } from '@/features/properties/CompareTray';
import '@/styles/features.css';

/**
 * Landing page. Uses a full-width PageContainer because the hero and bands are
 * full-bleed; each section supplies its own `.container`.
 */
export default function HomePage() {
  return (
    <PageContainer size="full" flush documentTitle="Find your next home">
      <div className="home-page">
        <Hero />
        <FeaturedListings />
        <StatsBand />
        <CityShowcase />
        <HowItWorks />
        <Testimonials />
        <CtaBanner />
        <CompareTray />
      </div>
    </PageContainer>
  );
}
