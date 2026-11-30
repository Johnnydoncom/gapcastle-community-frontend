import { Suspense } from "react";
import { CategoryNav, CategoryNavSkeleton } from "@/components/site/category-nav";
import { FooterHubNote } from "@/components/site/footer-hub-note";
import { DEFAULT_ABOUT, FooterAbout, FooterLinks } from "@/components/site/footer-info";
import { SiteChrome } from "@/components/site-chrome";
import type { SearchCategory } from "@/components/site/header-search";
import { getCategories } from "@/lib/server/api";

/**
 * The public marketplace: header, category strip, footer and the mobile tab bar.
 *
 * Categories come from the shared `use cache` entry, so awaiting them here is part of the
 * prerendered shell (no request-time API call). Passing them to the header search means the
 * browser no longer asks /api/backend/categories on every page load.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const searchCategories: SearchCategory[] = await getCategories()
    .then((response) => response.data.map(({ slug, name }) => ({ slug, name })))
    .catch(() => []);

  return (
    <SiteChrome
      searchCategories={searchCategories}
      categoryNav={
        <Suspense fallback={<CategoryNavSkeleton />}>
          <CategoryNav />
        </Suspense>
      }
      hubNote={
        <Suspense fallback="Collect from a Gratis Castle pickup hub.">
          <FooterHubNote />
        </Suspense>
      }
      footerAbout={
        <Suspense fallback={DEFAULT_ABOUT}>
          <FooterAbout />
        </Suspense>
      }
      footerLinks={
        <Suspense fallback={null}>
          <FooterLinks />
        </Suspense>
      }
    >
      {children}
    </SiteChrome>
  );
}
