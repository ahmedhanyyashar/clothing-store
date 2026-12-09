"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { saveAddress } from "@/features/address/actions"
import { isCountryCode } from "@/features/address/countries"
import type { SavedAddress } from "@/features/address/queries"
import {
  addressSchema,
  type AddressInput,
} from "@/features/address/validations"
import { route } from "@/lib/route"

import { AddressTextField } from "./AddressTextField"
import { LocationFields } from "./LocationFields"

const control =
  "w-full rounded-md border border-input bg-background px-3 text-sm"

const LABEL_SUGGESTIONS = ["Home", "Work", "Other"]

function initialValues(
  address: SavedAddress | undefined,
  isFirst: boolean
): AddressInput {
  return {
    label: address?.label ?? "",
    fullName: address?.fullName ?? "",
    phone: address?.phone ?? "",
    line1: address?.line1 ?? "",
    line2: address?.line2 ?? "",
    city: address?.city ?? "",
    region: address?.region ?? "",
    postalCode: address?.postalCode ?? "",
    country:
      address && isCountryCode(address.country)
        ? address.country
        : "US",
    notes: address?.notes ?? "",
    // the first address is the default whatever the box says
    isDefault: address?.isDefault ?? isFirst,
  }
}

/** Adds an address, or edits `address`. `isFirst` is true while the user has none saved. */
export function AddressForm({
  address,
  isFirst = false,
  next = "/account/addresses",
}: {
  address?: SavedAddress
  isFirst?: boolean
  /** Where to go after saving or cancelling: the page the shopper came from. */
  next?: string
}) {
  const router = useRouter()
  const form = useForm<AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: initialValues(address, isFirst),
  })
  // the current default stays the default until another address is chosen
  const defaultLocked =
    isFirst || address?.isDefault === true

  async function onSubmit(values: AddressInput) {
    const result = await saveAddress(
      address?.id ?? null,
      values
    )
    if (!result.ok) {
      for (const [field, message] of Object.entries(
        result.fieldErrors ?? {}
      )) {
        form.setError(field as keyof AddressInput, {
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
    toast.success("Address saved.")
    router.push(route(next))
    router.refresh()
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) =>
          void form.handleSubmit(onSubmit)(event)
        }
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="label"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Label (optional)</FormLabel>
              <FormControl>
                <Input list="address-labels" {...field} />
              </FormControl>
              <datalist id="address-labels">
                {LABEL_SUGGESTIONS.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
              <FormMessage />
            </FormItem>
          )}
        />
        <AddressTextField
          name="fullName"
          label="Full name"
          autoComplete="name"
        />
        <LocationFields />
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Delivery notes (optional)
              </FormLabel>
              <FormControl>
                <textarea
                  rows={3}
                  className={`${control} py-2`}
                  placeholder="Gate code, where to leave the parcel…"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="isDefault"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <input
                  type="checkbox"
                  className="size-4"
                  checked={field.value}
                  disabled={defaultLocked}
                  onChange={(event) =>
                    field.onChange(event.target.checked)
                  }
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              </FormControl>
              <FormLabel className="font-normal">
                {defaultLocked
                  ? "Default address"
                  : "Make this my default address"}
              </FormLabel>
            </FormItem>
          )}
        />

        {form.formState.errors.root && (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {form.formState.errors.root.message}
          </p>
        )}

        <div className="flex gap-2">
          <Button
            type="submit"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : "Save address"}
          </Button>
          <Button asChild variant="ghost">
            <Link href={route(next)}>Cancel</Link>
          </Button>
        </div>
      </form>
    </Form>
  )
}
