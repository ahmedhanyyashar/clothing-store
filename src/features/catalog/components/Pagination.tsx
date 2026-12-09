import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import {
  shopHref,
  type Sort,
} from "@/features/catalog/search-params"

type View = {
  category: string[]
  type: string[]
  q: string
  sort: Sort
}

/** At most `size` page numbers, kept around the current page. */
function visiblePages(
  page: number,
  pageCount: number,
  size = 5
) {
  const start = Math.max(
    1,
    Math.min(page - 2, pageCount - size + 1)
  )
  const end = Math.min(pageCount, start + size - 1)
  return Array.from(
    { length: end - start + 1 },
    (_, index) => start + index
  )
}

export function Pagination({
  page,
  pageCount,
  view,
}: {
  page: number
  pageCount: number
  view: View
}) {
  if (pageCount <= 1) return null

  const hrefFor = (target: number) =>
    shopHref({ ...view, page: target })

  return (
    <nav aria-label="Pagination" className="mt-10">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {/* the arrows keep their place at the ends, so the numbers do not move */}
        <li>
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link
                href={hrefFor(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft />
              </Link>
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled
              aria-label="Previous page"
            >
              <ChevronLeft />
            </Button>
          )}
        </li>
        {visiblePages(page, pageCount).map((target) => (
          <li key={target}>
            <Button
              asChild
              variant={
                target === page ? "default" : "outline"
              }
            >
              <Link
                href={hrefFor(target)}
                aria-label={`Page ${target}`}
                aria-current={
                  target === page ? "page" : undefined
                }
              >
                {target}
              </Link>
            </Button>
          </li>
        ))}
        <li>
          {page < pageCount ? (
            <Button asChild variant="outline">
              <Link
                href={hrefFor(page + 1)}
                aria-label="Next page"
              >
                <ChevronRight />
              </Link>
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled
              aria-label="Next page"
            >
              <ChevronRight />
            </Button>
          )}
        </li>
      </ul>
    </nav>
  )
}
