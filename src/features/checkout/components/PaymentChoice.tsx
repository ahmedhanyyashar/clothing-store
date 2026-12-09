import type { PaymentMethod } from "@/generated/prisma/client"

const PAYMENT_OPTIONS: {
  value: PaymentMethod
  label: string
  description: string
}[] = [
  {
    value: "CARD",
    label: "Pay by card",
    description:
      "You pay securely on Stripe's page. Visa, Mastercard and more.",
  },
  {
    value: "CASH_ON_DELIVERY",
    label: "Cash on delivery",
    description: "Pay when your order arrives.",
  },
]

/** How the shopper pays: by card on Stripe's page, or in cash on delivery. */
export function PaymentChoice({
  method,
  onChange,
}: {
  method: PaymentMethod
  onChange: (method: PaymentMethod) => void
}) {
  return (
    <section aria-labelledby="payment-heading">
      <h2
        id="payment-heading"
        className="text-lg font-semibold"
      >
        Payment
      </h2>
      <fieldset className="mt-3 space-y-3">
        <legend className="sr-only">
          Choose how to pay
        </legend>
        {PAYMENT_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer gap-3 rounded-lg border border-border p-4 has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name="payment"
              value={option.value}
              checked={method === option.value}
              onChange={() => onChange(option.value)}
              className="mt-1"
            />
            <span className="text-sm">
              <span className="block font-medium">
                {option.label}
              </span>
              <span className="text-muted-foreground">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
    </section>
  )
}
