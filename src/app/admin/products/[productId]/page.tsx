import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DeleteProduct } from "@/features/admin/components/DeleteProduct"
import { ProductForm } from "@/features/admin/components/ProductForm"
import { getAdminProduct } from "@/features/admin/product-queries"
import {
  priceText,
  type ProductInput,
} from "@/features/admin/product-validations"
import { requireRole } from "@/features/auth/session"

export const metadata: Metadata = { title: "Edit product" }

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ productId: string }>
}) {
  const { productId } = await params
  await requireRole("ADMIN", `/admin/products/${productId}`)

  const product = await getAdminProduct(productId)
  if (!product) notFound()

  const values: ProductInput = {
    name: product.name,
    description: product.description,
    price: priceText(product.priceCents),
    category: product.category,
    type: product.type,
    bestSeller: product.bestSeller,
    // each size remembers the stock it had when the page loaded
    sizes: product.sizes.map((size) => ({
      label: size.label,
      stock: size.stock,
      expectedStock: size.stock,
    })),
    photos: product.images.map(({ id, url }) => ({
      id,
      key: null,
      url,
    })),
    colors: product.colors.map(({ name, hex }) => ({
      name,
      hex,
    })),
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Edit {product.name}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <ProductForm id={product.id} product={values} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>Delete</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DeleteProduct
            id={product.id}
            name={product.name}
          />
        </CardContent>
      </Card>
    </>
  )
}
