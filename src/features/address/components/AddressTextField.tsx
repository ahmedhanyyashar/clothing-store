"use client"

import type { ComponentProps } from "react"
import { useFormContext } from "react-hook-form"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import type { AddressInput } from "@/features/address/validations"

/** One text input of the address form, with its label and its message. */
export function AddressTextField({
  name,
  label,
  ...input
}: {
  name: keyof AddressInput & string
  label: string
} & Omit<ComponentProps<typeof Input>, "name">) {
  const { control } = useFormContext<AddressInput>()

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              {...input}
              {...field}
              value={String(field.value ?? "")}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
