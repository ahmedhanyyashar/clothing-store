import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { AddressForm } from "@/features/address/components/AddressForm"
import { getAddress } from "@/features/address/queries"
import { requireUser } from "@/features/auth/session"

export const metadata: Metadata = { title: "Edit address" }

export default async function EditAddressPage({
  params,
}: {
  params: Promise<{ addressId: string }>
}) {
  const { addressId } = await params
  const user = await requireUser(
    `/account/addresses/${addressId}`
  )
  // someone else's address is indistinguishable from one that does not exist
  const address = await getAddress(user.id, addressId)
  if (!address) notFound()

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit address</CardTitle>
      </CardHeader>
      <CardContent>
        <AddressForm address={address} />
      </CardContent>
    </Card>
  )
}
