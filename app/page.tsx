import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

export default function Page() {
  return (
    <main className="w-full">
      <Hero />
      <HowItWorks />
      <WhyTramerli />
      <ClosingCTA />
    </main>
  );
}
