import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/db/client"
import { formatPrice } from "@/lib/format"
import { publicUrl } from "@/lib/storage/client"

import { actorOf, recordAudit } from "./audit"
import type { Admin } from "./order-actions"
import {
  allArrived,
  deleteFiles,
  removableKeys,
} from "./photo-files"
import {
  count,
  describeDetails,
  lockProduct,
  PhotosChanged,
  removeSizes,
  StockChanged,
  writeColors,
  writePhotos,
  writeSizes,
  type StoredProduct,
} from "./product-update-steps"
import {
  parsePrice,
  type ProductInput,
} from "./product-validations"

/** Why a photo list was refused. */
export type PhotoProblem =
  /** A photo that was just uploaded is not in the bucket, or is not an image. */
  | { ok: false; reason: "photos-missing" }
  /** The list names a photo this product does not have: someone else changed them. */
  | { ok: false; reason: "photos-changed" }

export type ProductChange =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: "not-found" }
  | PhotoProblem
  /** Stock was changed by someone else (a sale, another admin) since the form loaded. */
  | { ok: false; reason: "stock-changed"; sizes: string[] }

const newKeys = (input: ProductInput) =>
  input.photos.flatMap((photo) =>
    photo.key ? [photo.key] : []
  )

type Tx = Prisma.TransactionClient

/** The product's own fields, as stored. */
const detailsOf = (
  input: ProductInput,
  priceCents: number
) => ({
  name: input.name,
  description: input.description,
  priceCents,
  category: input.category,
  type: input.type,
  bestSeller: input.bestSeller,
})

/** Adds a product. A product without photos shows a placeholder. */
export async function createProduct(
  admin: Admin,
  input: ProductInput
): Promise<{ ok: true; id: string } | PhotoProblem> {
  const priceCents = parsePrice(input.price)!
  // a new product has no photos to keep, only ones just uploaded
  if (input.photos.some((photo) => photo.id !== null))
    return { ok: false, reason: "photos-changed" }
  if (!(await allArrived(newKeys(input))))
    return { ok: false, reason: "photos-missing" }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        ...detailsOf(input, priceCents),
        sizes: {
          create: input.sizes.map((size, position) => ({
            label: size.label,
            stock: size.stock,
            position,
          })),
        },
        colors: { create: input.colors },
        images: {
          create: input.photos.map((photo, position) => ({
            key: photo.key!,
            url: publicUrl(photo.key!),
            position,
          })),
        },
      },
      select: { id: true },
    })
    await recordAudit(tx, {
      actor: actorOf(admin),
      action: "product.create",
      targetType: "product",
      targetId: product.id,
      summary: `"${input.name}" was added at ${formatPrice(priceCents)} with sizes ${input.sizes.map((s) => s.label).join(", ")}${input.photos.length > 0 ? ` and ${count(input.photos.length, "photo")}` : ""}`,
    })
    return { ok: true as const, id: product.id }
  })
}

/** Writes every part of the edit, in the order the audit entry reads. */
async function applyChanges(
  tx: Tx,
  product: StoredProduct,
  input: ProductInput,
  priceCents: number
) {
  const changes = describeDetails(
    product,
    input,
    priceCents
  )
  changes.push(...(await writeSizes(tx, product, input)))
  const photos = await writePhotos(tx, product, input)
  changes.push(
    ...photos.changes,
    ...(await removeSizes(tx, product, input)),
    ...(await writeColors(tx, product, input))
  )
  await tx.product.update({
    where: { id: product.id },
    data: detailsOf(input, priceCents),
  })
  return { changes, remove: photos.remove }
}

/**
 * Saves a product. The audit entry says exactly what changed, and a save that
 * changes nothing writes nothing.
 *
 * Stock needs care, because it also changes whenever someone buys: see
 * `writeSizes`. An old form can never overwrite a sale.
 */
export async function updateProduct(
  admin: Admin,
  id: string,
  input: ProductInput
): Promise<ProductChange> {
  const priceCents = parsePrice(input.price)!
  if (!(await allArrived(newKeys(input))))
    return { ok: false, reason: "photos-missing" }

  // files to delete once the save has gone through
  let remove: string[] = []

  try {
    const result = await prisma.$transaction(async (tx) => {
      const product = await lockProduct(tx, id)
      if (!product)
        return {
          ok: false as const,
          reason: "not-found" as const,
        }

      const applied = await applyChanges(
        tx,
        product,
        input,
        priceCents
      )
      remove = applied.remove
      const { changes } = applied

      if (changes.length === 0)
        return { ok: true as const, id, changed: false }
      await recordAudit(tx, {
        actor: actorOf(admin),
        action: "product.update",
        targetType: "product",
        targetId: id,
        summary: `"${input.name}": ${changes.join("; ")}`,
      })
      return { ok: true as const, id, changed: true }
    })
    if (result.ok) await deleteFiles(remove)
    return result
  } catch (error) {
    if (error instanceof PhotosChanged)
      return { ok: false, reason: "photos-changed" }
    if (error instanceof StockChanged)
      return {
        ok: false,
        reason: "stock-changed",
        sizes: error.sizes,
      }
    throw error
  }
}

/**
 * Deletes a product for good, with its sizes, colors and photos, files included.
 * Orders already placed keep their own copy of what was bought, so they are
 * unaffected, and a file an order still shows is kept; the audit entry keeps
 * the name and price.
 */
export async function deleteProduct(
  admin: Admin,
  id: string
): Promise<
  { ok: true } | { ok: false; reason: "not-found" }
> {
  let remove: string[] = []
  const result = await prisma.$transaction(async (tx) => {
    const product = await lockProduct(tx, id)
    if (!product)
      return {
        ok: false as const,
        reason: "not-found" as const,
      }

    await tx.product.delete({ where: { id } })
    remove = await removableKeys(tx, product.images)
    await recordAudit(tx, {
      actor: actorOf(admin),
      action: "product.delete",
      targetType: "product",
      targetId: id,
      summary: `"${product.name}" (${formatPrice(product.priceCents)}, ${product.sizes.length} ${product.sizes.length === 1 ? "size" : "sizes"}) was deleted`,
    })
    return { ok: true as const }
  })
  if (result.ok) await deleteFiles(remove)
  return result
}
