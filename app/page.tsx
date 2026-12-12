import { DocumentationSection } from "@/components/landing/DocumentationSection";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { LandingNav } from "@/components/landing/LandingNav";
import { PipelineBand } from "@/components/landing/PipelineBand";
import { PricingSection } from "@/components/landing/PricingSection";
import { ToolGrid } from "@/components/landing/ToolGrid";
import { WorkspaceShowcase } from "@/components/landing/WorkspaceShowcase";

/**
 * Landing page — sticky nav, 3D Hero, interactive working preview of the
 * unified workspace, 8-engine capabilities grid, architecture overview,
 * complete documentation tabs, pricing tiers, and footer.
 */
export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <LandingNav />
      <main>
        <Hero />
        <WorkspaceShowcase />
        <ToolGrid />
        <PipelineBand />
        <DocumentationSection />
        <PricingSection />
      </main>
      <Footer />
    </div>
  );
}
