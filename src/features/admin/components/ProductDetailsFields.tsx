"use client"

import { useFormContext } from "react-hook-form"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ProductInput } from "@/features/admin/product-validations"
import {
  CATEGORIES,
  CATEGORY_INFO,
  PRODUCT_TYPES,
  TYPE_INFO,
} from "@/features/catalog/taxonomy"

import { FieldError } from "./FieldError"

const control =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm"

/** The product's own fields: name, description, price, category, type and the best-seller flag. */
export function ProductDetailsFields() {
  const {
    register,
    formState: { errors },
  } = useFormContext<ProductInput>()

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" {...register("name")} />
        <FieldError message={errors.name?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          rows={4}
          className={`${control} h-auto py-2`}
          {...register("description")}
        />
        <FieldError message={errors.description?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="price">Price (USD)</Label>
          <Input
            id="price"
            inputMode="decimal"
            placeholder="24.99"
            {...register("price")}
          />
          <FieldError message={errors.price?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Category</Label>
          <select
            id="category"
            className={control}
            {...register("category")}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_INFO[category].label}
              </option>
            ))}
          </select>
          <FieldError message={errors.category?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="type">Type</Label>
          <select
            id="type"
            className={control}
            {...register("type")}
          >
            {PRODUCT_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_INFO[type].label}
              </option>
            ))}
          </select>
          <FieldError message={errors.type?.message} />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4"
          {...register("bestSeller")}
        />
        Show among the best sellers on the home page
      </label>
    </>
  )
}
