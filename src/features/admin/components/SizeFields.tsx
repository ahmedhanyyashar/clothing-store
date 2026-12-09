"use client"

import {
  useFieldArray,
  useFormContext,
} from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  MAX_SIZES,
  type ProductInput,
} from "@/features/admin/product-validations"

import { FieldError } from "./FieldError"

/** The sizes of a product with the stock of each. An existing size is known by its label and is not renamed. */
export function SizeFields() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ProductInput>()
  const sizes = useFieldArray({ control, name: "sizes" })

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">
        Sizes and stock
      </legend>
      {sizes.fields.map((field, index) => (
        <div
          key={field.id}
          className="flex flex-wrap items-start gap-3"
        >
          <div className="space-y-1">
            <Label
              htmlFor={`size-${index}`}
              className="sr-only"
            >
              Size {index + 1}
            </Label>
            <Input
              id={`size-${index}`}
              placeholder="Size, e.g. M"
              className="w-32"
              readOnly={field.expectedStock !== null}
              {...register(`sizes.${index}.label`)}
            />
            <FieldError
              message={
                errors.sizes?.[index]?.label?.message
              }
            />
          </div>
          <div className="space-y-1">
            <Label
              htmlFor={`stock-${index}`}
              className="sr-only"
            >
              Stock of size {field.label || index + 1}
            </Label>
            <Input
              id={`stock-${index}`}
              type="number"
              min={0}
              className="w-28"
              {...register(`sizes.${index}.stock`, {
                valueAsNumber: true,
              })}
            />
            <FieldError
              message={
                errors.sizes?.[index]?.stock?.message
              }
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove size ${field.label || index + 1}`}
            disabled={sizes.fields.length === 1}
            onClick={() => sizes.remove(index)}
          >
            Remove
          </Button>
        </div>
      ))}
      <FieldError
        message={
          errors.sizes?.message ??
          errors.sizes?.root?.message
        }
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={sizes.fields.length >= MAX_SIZES}
        onClick={() =>
          sizes.append({
            label: "",
            stock: 0,
            expectedStock: null,
          })
        }
      >
        Add a size
      </Button>
    </fieldset>
  )
}
