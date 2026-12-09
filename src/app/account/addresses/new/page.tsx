import type { Metadata } from "next"
import { redirect } from "next/navigation"

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { AddressForm } from "@/features/address/components/AddressForm"
import { listAddresses } from "@/features/address/queries"
import { MAX_ADDRESSES } from "@/features/address/validations"
import { requireUser } from "@/features/auth/session"
import { getSafeRedirect } from "@/lib/utils"

export const metadata: Metadata = { title: "Add address" }

export default async function NewAddressPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const user = await requireUser("/account/addresses/new")
  const existing = await listAddresses(user.id)
  // the form would be refused on save, so do not offer it
  if (existing.length >= MAX_ADDRESSES)
    redirect("/account/addresses")

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add an address</CardTitle>
      </CardHeader>
      <CardContent>
        <AddressForm
          isFirst={existing.length === 0}
          next={getSafeRedirect(next, "/account/addresses")}
        />
      </CardContent>
    </Card>
  )
}
