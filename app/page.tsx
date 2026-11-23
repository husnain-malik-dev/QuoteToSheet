import { QuoteSnap } from "@/components/quote/quote-snap";
import { SiteHeader } from "@/components/site-header";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <QuoteSnap />
      </main>
    </>
  );
}
