import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { SearchParams } from "nuqs/server"
import { Suspense } from "react"

import { TrackView } from "@/components/analytics/TrackView"
import { Container } from "@/components/layout/Container"
import { EmptyState } from "@/features/catalog/components/EmptyState"
import { Pagination } from "@/features/catalog/components/Pagination"
import { ProductGrid } from "@/features/catalog/components/ProductGrid"
import { ProductGridSkeleton } from "@/features/catalog/components/ProductGridSkeleton"
import { SearchBox } from "@/features/catalog/components/SearchBox"
import { ShopFilters } from "@/features/catalog/components/ShopFilters"
import { SortSelect } from "@/features/catalog/components/SortSelect"
import {
  listProducts,
  PAGE_SIZE,
} from "@/features/catalog/queries"
import {
  shopHref,
  shopSearchParams,
  toShopQuery,
} from "@/features/catalog/search-params"

// filters, search, sort and pages are all views of one list: they share its
// canonical address
export const metadata: Metadata = {
  title: "Shop",
  description:
    "Browse the full catalog and filter by category, type or search.",
  alternates: { canonical: "/shop" },
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const view = await shopSearchParams.parse(searchParams)

  return (
    <Container className="py-12">
      <h1 className="text-4xl font-semibold tracking-tight">
        Shop
      </h1>

      <div className="mt-8 flex flex-col gap-8 lg:flex-row">
        <ShopFilters />

        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <SearchBox />
            <SortSelect />
          </div>

          {/* keyed by the view, so a new filter shows the skeleton again */}
          <Suspense
            key={JSON.stringify(view)}
            fallback={<ProductGridSkeleton />}
          >
            <Results view={view} />
          </Suspense>
        </div>
      </div>
    </Container>
  )
}

async function Results({
  view,
}: {
  view: Awaited<ReturnType<typeof shopSearchParams.parse>>
}) {
  const { items, total, page, pageCount } =
    await listProducts(toShopQuery(view))

  // a page number past the end is a bad link, not an empty shop
  if (page > pageCount) notFound()

  if (total === 0) {
    return (
      <EmptyState
        message="No products match these filters."
        action={
          <Link
            href={shopHref()}
            className="text-sm font-medium underline"
          >
            Clear all filters
          </Link>
        }
      />
    )
  }

  const first = (page - 1) * PAGE_SIZE + 1
  const last = first + items.length - 1

  return (
    <>
      <p
        className="mb-4 text-sm text-muted-foreground"
        aria-live="polite"
      >
        Showing {first}–{last} of {total}{" "}
        {total === 1 ? "product" : "products"}
      </p>
      <TrackView
        name="product_list_viewed"
        props={{ results: total }}
      />
      <ProductGrid products={items} />
      <Pagination
        page={page}
        pageCount={pageCount}
        view={view}
      />
    </>
  )
}
