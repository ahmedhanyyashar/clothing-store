import {
  CATEGORY_INFO,
  TYPE_INFO,
} from "@/features/catalog/taxonomy"
import type { Prisma } from "@/generated/prisma/client"
import { formatPrice } from "@/lib/format"
import { publicUrl } from "@/lib/storage/client"

import { removableKeys } from "./photo-files"
import type { ProductInput } from "./product-validations"

type Tx = Prisma.TransactionClient

/** A product as stored, with everything an edit compares against. */
export type StoredProduct = Prisma.ProductGetPayload<{
  include: { sizes: true; colors: true; images: true }
}>

/** Thrown inside the transaction to roll the whole save back. */
export class PhotosChanged extends Error {}

export class StockChanged extends Error {
  constructor(readonly sizes: string[]) {
    super("stock changed")
  }
}

export const count = (n: number, noun: string) =>
  `${n} ${noun}${n === 1 ? "" : "s"}`

/**
 * Reads a product with its row locked, so admins editing it take turns.
 * NO KEY UPDATE, so an order inserting a row that points at the product is not blocked.
 */
export async function lockProduct(
  tx: Tx,
  id: string
): Promise<StoredProduct | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "product" WHERE id = ${id} FOR NO KEY UPDATE
  `
  if (rows.length === 0) return null
  return tx.product.findUniqueOrThrow({
    where: { id },
    include: {
      sizes: { orderBy: { position: "asc" } },
      colors: { orderBy: { id: "asc" } },
      images: { orderBy: { position: "asc" } },
    },
  })
}

/** What changed in the product's own fields, in words. */
export function describeDetails(
  product: StoredProduct,
  input: ProductInput,
  priceCents: number
) {
  const changes: string[] = []
  const was = (
    before: string,
    after: string,
    label: string
  ) => {
    if (before !== after)
      changes.push(`${label} ${before} → ${after}`)
  }

  if (product.name !== input.name)
    changes.push(`renamed from "${product.name}"`)
  was(
    formatPrice(product.priceCents),
    formatPrice(priceCents),
    "price"
  )
  was(
    CATEGORY_INFO[product.category].label,
    CATEGORY_INFO[input.category].label,
    "category"
  )
  was(
    TYPE_INFO[product.type].label,
    TYPE_INFO[input.type].label,
    "type"
  )
  if (product.bestSeller !== input.bestSeller)
    changes.push(
      input.bestSeller
        ? "made a best seller"
        : "no longer a best seller"
    )
  if (product.description !== input.description)
    changes.push("description changed")
  return changes
}

/**
 * Adds new sizes, sets stock the admin changed and puts sizes in order. A
 * size's stock is written only if the admin changed that number and it is still
 * what the admin saw (compare-and-set); otherwise the save is refused.
 * Sizes are identified by their label, so a label is never edited in place.
 */
export async function writeSizes(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput
) {
  const changes: string[] = []
  const conflicts: string[] = []
  const existing = new Map(
    product.sizes.map((size) => [size.label, size])
  )

  for (const [position, size] of input.sizes.entries()) {
    const row = existing.get(size.label)
    if (!row) {
      await tx.productSize.create({
        data: {
          productId: product.id,
          label: size.label,
          stock: size.stock,
          position,
        },
      })
      changes.push(
        `size ${size.label} added with ${size.stock} in stock`
      )
      continue
    }

    const edited =
      size.expectedStock !== null &&
      size.stock !== size.expectedStock
    if (edited && row.stock !== size.stock) {
      const { count } = await tx.productSize.updateMany({
        where: { id: row.id, stock: size.expectedStock! },
        data: { stock: size.stock },
      })
      if (count === 0) conflicts.push(size.label)
      else
        changes.push(
          `stock of ${size.label} ${row.stock} → ${size.stock}`
        )
    }
    if (row.position !== position) {
      await tx.productSize.update({
        where: { id: row.id },
        data: { position },
      })
    }
  }
  if (conflicts.length > 0)
    throw new StockChanged(conflicts)
  return changes
}

/** Deletes the sizes the form no longer lists. */
export async function removeSizes(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput
) {
  const kept = new Set(
    input.sizes.map((size) => size.label)
  )
  const changes: string[] = []
  for (const row of product.sizes) {
    if (kept.has(row.label)) continue
    await tx.productSize.delete({ where: { id: row.id } })
    changes.push(`size ${row.label} removed`)
  }
  return changes
}

/** Deletes the photos the form no longer lists and returns them with the files that may go. */
async function dropPhotos(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput
) {
  const keep = new Set(
    input.photos.map((photo) => photo.id)
  )
  const dropped = product.images.filter(
    (image) => !keep.has(image.id)
  )
  if (dropped.length === 0) return { dropped, remove: [] }
  await tx.productImage.deleteMany({
    where: { id: { in: dropped.map((i) => i.id) } },
  })
  return {
    dropped,
    remove: await removableKeys(tx, dropped),
  }
}

/**
 * Keeps the photos listed, drops the rest and adds the new ones. Returns the
 * files to delete once the save has gone through.
 */
export async function writePhotos(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput
) {
  const owned = new Set(product.images.map((i) => i.id))
  if (
    input.photos.some(
      (photo) => photo.id !== null && !owned.has(photo.id)
    )
  )
    throw new PhotosChanged()

  const changes: string[] = []
  const { dropped, remove } = await dropPhotos(
    tx,
    product,
    input
  )
  if (dropped.length > 0)
    changes.push(
      `${count(dropped.length, "photo")} removed`
    )

  let added = 0
  let moved = false
  for (const [position, photo] of input.photos.entries()) {
    if (photo.id === null) {
      await tx.productImage.create({
        data: {
          productId: product.id,
          key: photo.key!,
          url: publicUrl(photo.key!),
          position,
        },
      })
      added += 1
      continue
    }
    const row = product.images.find(
      (i) => i.id === photo.id
    )!
    if (row.position !== position) {
      await tx.productImage.update({
        where: { id: row.id },
        data: { position },
      })
      moved = true
    }
  }
  if (added > 0)
    changes.push(`${count(added, "photo")} added`)
  else if (moved && dropped.length === 0)
    changes.push("photos reordered")
  return { changes, remove }
}

const colorKey = (c: { name: string; hex: string }) =>
  `${c.name.toLowerCase()}|${c.hex.toLowerCase()}`

/** Replaces the colors only when the set of colors changed. */
export async function writeColors(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput
) {
  const sorted = (
    colors: { name: string; hex: string }[]
  ) => colors.map(colorKey).sort().join(",")
  if (sorted(product.colors) === sorted(input.colors))
    return []

  await tx.productColor.deleteMany({
    where: { productId: product.id },
  })
  await tx.productColor.createMany({
    data: input.colors.map((c) => ({
      ...c,
      productId: product.id,
    })),
  })
  return ["colors changed"]
}
