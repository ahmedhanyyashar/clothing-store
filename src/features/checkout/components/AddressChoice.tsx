import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { SavedAddress } from "@/features/address/queries"
import { addressLines } from "@/features/address/validations"
import { route } from "@/lib/route"

const NEW_ADDRESS = route(
  "/account/addresses/new?next=/checkout"
)

/** The saved addresses to deliver to, or a way to add the first one. */
export function AddressChoice({
  addresses,
  addressId,
  onChange,
}: {
  addresses: SavedAddress[]
  addressId: string | undefined
  onChange: (id: string) => void
}) {
  return (
    <section aria-labelledby="address-heading">
      <h2
        id="address-heading"
        className="text-lg font-semibold"
      >
        Delivery address
      </h2>
      {addresses.length === 0 ? (
        <div className="mt-3 space-y-3">
          <p className="text-muted-foreground">
            You have no saved address yet.
          </p>
          <Button asChild>
            <Link href={NEW_ADDRESS}>Add an address</Link>
          </Button>
        </div>
      ) : (
        <fieldset className="mt-3 space-y-3">
          <legend className="sr-only">
            Choose an address
          </legend>
          {addresses.map((address) => (
            <label
              key={address.id}
              className="flex cursor-pointer gap-3 rounded-lg border border-border p-4 has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="address"
                value={address.id}
                checked={addressId === address.id}
                onChange={() => onChange(address.id)}
                className="mt-1"
              />
              <span className="text-sm">
                <span className="block font-medium">
                  {address.label ?? address.line1}
                  {address.isDefault && " (default)"}
                </span>
                {addressLines(address).map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
                <span className="block text-muted-foreground">
                  {address.phone}
                </span>
              </span>
            </label>
          ))}
          <Button asChild variant="link" className="px-0">
            <Link href={NEW_ADDRESS}>
              Add another address
            </Link>
          </Button>
        </fieldset>
      )}
    </section>
  )
}
