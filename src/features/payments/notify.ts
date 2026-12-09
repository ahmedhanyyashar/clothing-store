import { sendOrderConfirmation } from "@/features/orders/email"
import { logger } from "@/lib/logger"

import type { WebhookResult } from "./webhook"

/** Tells the customer an order was just paid. A mail failure is logged and changes nothing. */
export function announcePayment(result: WebhookResult) {
  if (result.outcome !== "paid") return
  void sendOrderConfirmation(result.orderId).catch(
    (error) =>
      logger.error("order confirmation email failed", error)
  )
}
