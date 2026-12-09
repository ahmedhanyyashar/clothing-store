"use client"

import {
  useFieldArray,
  useFormContext,
} from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  MAX_COLORS,
  type ProductInput,
} from "@/features/admin/product-validations"

import { FieldError } from "./FieldError"

/** The colors a product comes in, each a name and a swatch. */
export function ColorFields() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ProductInput>()
  const colors = useFieldArray({ control, name: "colors" })

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">
        Colors (optional)
      </legend>
      {colors.fields.map((field, index) => (
        <div
          key={field.id}
          className="flex flex-wrap items-start gap-3"
        >
          <div className="space-y-1">
            <Label
              htmlFor={`color-name-${index}`}
              className="sr-only"
            >
              Color name {index + 1}
            </Label>
            <Input
              id={`color-name-${index}`}
              placeholder="Color, e.g. Navy"
              className="w-40"
              {...register(`colors.${index}.name`)}
            />
            <FieldError
              message={
                errors.colors?.[index]?.name?.message
              }
            />
          </div>
          <div className="space-y-1">
            <Label
              htmlFor={`color-hex-${index}`}
              className="sr-only"
            >
              Color {index + 1}
            </Label>
            <input
              id={`color-hex-${index}`}
              type="color"
              className="h-9 w-14 rounded-md border border-input bg-background p-1"
              {...register(`colors.${index}.hex`)}
            />
            <FieldError
              message={errors.colors?.[index]?.hex?.message}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove color ${field.name || index + 1}`}
            onClick={() => colors.remove(index)}
          >
            Remove
          </Button>
        </div>
      ))}
      <FieldError
        message={
          errors.colors?.message ??
          errors.colors?.root?.message
        }
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={colors.fields.length >= MAX_COLORS}
        onClick={() =>
          colors.append({ name: "", hex: "#000000" })
        }
      >
        Add a color
      </Button>
    </fieldset>
  )
}
