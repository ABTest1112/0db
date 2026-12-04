import { AppStoreSection, FinalCta } from "@/components/marketing/cta-sections";
import { EditorSection } from "@/components/marketing/editor-section";
import { CaptionDefs } from "@/components/marketing/fake-video";
import { FeaturesSection } from "@/components/marketing/features-section";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { ManagerSection } from "@/components/marketing/manager-section";
import { ReviewsSection } from "@/components/marketing/reviews-section";

export default function HomePage() {
  return (
    <>
      <CaptionDefs />
      <Hero />
      <HowItWorks />
      <ManagerSection />
      <FeaturesSection />
      <EditorSection />
      <ReviewsSection />
      <FinalCta />
      <AppStoreSection />
    </>
  );
}
