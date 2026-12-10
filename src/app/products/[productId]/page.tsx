import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache } from "react"

import { TrackView } from "@/components/analytics/TrackView"
import { Container } from "@/components/layout/Container"
import { AddToCart } from "@/features/cart/components/AddToCart"
import { ProductGallery } from "@/features/catalog/components/ProductGallery"
import { ProductInfo } from "@/features/catalog/components/ProductInfo"
import { getProduct } from "@/features/catalog/queries"

// the page and its metadata both need the product, so ask the database once
const loadProduct = cache(getProduct)

type Props = { params: Promise<{ productId: string }> }

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { productId } = await params
  const product = await loadProduct(productId)
  if (!product) return {}
  const image = product.images[0]?.url
  return {
    title: product.name,
    description: product.description,
    alternates: { canonical: `/products/${product.id}` },
    openGraph: {
      siteName: "Clothing Store",
      type: "website",
      images: image ? [image] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      images: image ? [image] : undefined,
    },
  }
}

export default async function ProductPage({
  params,
}: Props) {
  const { productId } = await params
  const product = await loadProduct(productId)
  if (!product) notFound()

  return (
    <Container className="py-12">
      <TrackView
        name="product_viewed"
        props={{
          category: String(product.category),
          type: String(product.type),
        }}
      />
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href="/" className="hover:underline">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/shop" className="hover:underline">
              Shop
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li
            aria-current="page"
            className="text-foreground"
          >
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <ProductGallery
          images={product.images}
          name={product.name}
        />
        <ProductInfo product={product}>
          <AddToCart
            productId={product.id}
            sizes={product.sizes}
          />
        </ProductInfo>
      </div>
    </Container>
  )
}
