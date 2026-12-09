"use server"

import { headers } from "next/headers"
import { z } from "zod"

import {
  clientAddress,
  takeRequest,
} from "@/lib/rate-limit"

import { cartItemSchema, MAX_LINES } from "./model"
import { getCartProducts } from "./queries"

/** Lookups one address may make in a minute: far more than a shopper needs. */
const LOOKUPS_PER_MINUTE = 60

const inputSchema = z.array(cartItemSchema).max(MAX_LINES)

/**
 * Looks up the products in a cart. It is public on purpose: it returns only
 * what the shop pages already show, for ids the caller names. The shopper's
 * cart itself never leaves the browser until checkout.
 */
export async function loadCartProducts(items: unknown) {
  const address = clientAddress(await headers())
  if (
    !(await takeRequest(
      "cart",
      address,
      LOOKUPS_PER_MINUTE,
      60_000
    ))
  )
    throw new Error(
      "Too many requests. Try again in a moment."
    )
  return getCartProducts(inputSchema.parse(items))
}
