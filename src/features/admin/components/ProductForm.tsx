"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  FormProvider,
  useForm,
  useWatch,
  type FieldPath,
} from "react-hook-form"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { PhotoFields } from "@/features/admin/components/PhotoFields"
import { saveProductAction } from "@/features/admin/product-actions"
import {
  productSchema,
  type ProductInput,
} from "@/features/admin/product-validations"

import { ColorFields } from "./ColorFields"
import { FieldError } from "./FieldError"
import { ProductDetailsFields } from "./ProductDetailsFields"
import { SizeFields } from "./SizeFields"

const LIST = "/admin/products"

const EMPTY: ProductInput = {
  name: "",
  description: "",
  price: "",
  category: "MEN",
  type: "T_SHIRTS",
  bestSeller: false,
  sizes: [{ label: "", stock: 0, expectedStock: null }],
  photos: [],
  colors: [],
}

/**
 * Adds a product, or edits `product` (pass its values, with each size's
 * `expectedStock` set to the stock it has now).
 */
export function ProductForm({
  id,
  product = EMPTY,
}: {
  id?: string
  product?: ProductInput
}) {
  const router = useRouter()
  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: product,
  })
  const {
    control: formControl,
    formState: { errors, isSubmitting },
  } = form
  // not a field array: a photo has no input of its own to register
  const photos = useWatch({
    control: formControl,
    name: "photos",
  })

  async function onSubmit(values: ProductInput) {
    const result = await saveProductAction(
      id ?? null,
      values
    )
    if (!result.ok) {
      for (const [path, message] of Object.entries(
        result.fieldErrors ?? {}
      )) {
        form.setError(path as FieldPath<ProductInput>, {
          message,
        })
      }
      if (result.message || !result.fieldErrors) {
        form.setError("root", {
          message:
            result.message ??
            "Something went wrong. Try again.",
        })
      }
      return
    }
    toast.success(id ? "Product saved." : "Product added.")
    router.push(LIST)
    router.refresh()
  }

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={(event) =>
          void form.handleSubmit(onSubmit)(event)
        }
        className="space-y-6"
      >
        <ProductDetailsFields />

        <SizeFields />

        <PhotoFields
          photos={photos}
          change={(update) =>
            form.setValue(
              "photos",
              update(form.getValues("photos")),
              { shouldDirty: true }
            )
          }
          error={
            errors.photos?.message ??
            errors.photos?.root?.message
          }
        />

        <ColorFields />

        <FieldError message={errors.root?.message} />

        <div className="flex gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving…"
              : id
                ? "Save changes"
                : "Add product"}
          </Button>
          <Button asChild variant="ghost">
            <Link href={LIST}>Cancel</Link>
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
