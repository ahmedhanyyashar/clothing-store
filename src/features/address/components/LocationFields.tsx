"use client"

import { useFormContext, useWatch } from "react-hook-form"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  COUNTRIES,
  COUNTRY_CODES,
} from "@/features/address/countries"
import type { AddressInput } from "@/features/address/validations"

import { AddressTextField } from "./AddressTextField"

const select =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm"

/** The country and the fields that follow its rules: street, city, region and postal code. */
export function LocationFields() {
  const form = useFormContext<AddressInput>()
  const country =
    COUNTRIES[
      useWatch({ control: form.control, name: "country" })
    ]

  return (
    <>
      <FormField
        control={form.control}
        name="country"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Country</FormLabel>
            <FormControl>
              <select
                className={select}
                autoComplete="country"
                {...field}
                onChange={(event) => {
                  field.onChange(event)
                  // the region list and the rules for the postal code and phone change
                  form.setValue("region", "")
                  if (form.formState.isSubmitted)
                    void form.trigger()
                }}
              >
                {COUNTRY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {COUNTRIES[code].name}
                  </option>
                ))}
              </select>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <AddressTextField
        name="phone"
        label="Phone"
        type="tel"
        autoComplete="tel"
      />
      <AddressTextField
        name="line1"
        label="Street address"
        autoComplete="address-line1"
      />
      <AddressTextField
        name="line2"
        label="Apartment, suite, floor (optional)"
        autoComplete="address-line2"
      />
      <AddressTextField
        name="city"
        label="City"
        autoComplete="address-level2"
      />
      <FormField
        control={form.control}
        name="region"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              {country.regionLabel}
              {country.regionRequired ? "" : " (optional)"}
            </FormLabel>
            <FormControl>
              {country.regions ? (
                <select
                  className={select}
                  autoComplete="address-level1"
                  {...field}
                >
                  <option value="">Choose…</option>
                  {country.regions.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  autoComplete="address-level1"
                  {...field}
                />
              )}
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {country.postalCode && (
        <AddressTextField
          name="postalCode"
          label="Postal code"
          autoComplete="postal-code"
          placeholder={country.postalCode.example}
        />
      )}
    </>
  )
}
