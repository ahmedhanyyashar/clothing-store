import nodemailer, { type Transporter } from "nodemailer"

import { env } from "@/env"
import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"

export type EmailMessage = {
  to: string
  subject: string
  html: string
  text: string
}

/** Builds a send function around any nodemailer-compatible transport. */
export function createMailer(
  transport: Pick<Transporter, "sendMail">,
  from: string
) {
  return async function sendEmail(message: EmailMessage) {
    await transport.sendMail({ from, ...message })
  }
}

// SMTP keeps the provider swappable: Mailpit locally, any SMTP service in
// production. The connection opens on the first send, not at import.
// Without SMTP_URL there is no transport: mail is only kept in the outbox.
const send = env.SMTP_URL
  ? createMailer(
      nodemailer.createTransport(env.SMTP_URL),
      `Clothing Store <${env.EMAIL_FROM}>`
    )
  : undefined

let warned = false

/** Attempts made on a message before it is left for a person to look at. */
export const MAX_ATTEMPTS = 8

/**
 * Sends a message. One that cannot be delivered is kept in the outbox and tried
 * again by `retryFailedEmails`, so a mail outage loses nothing. It throws only
 * when the message could not even be kept.
 */
export async function sendEmail(message: EmailMessage) {
  // `.example` is a reserved name that never reaches a real inbox, and the demo
  // accounts use it: mailing them can only bounce (or fail in the SES sandbox),
  // so nothing is sent, in any environment.
  if (message.to.toLowerCase().endsWith(".example")) return
  if (!send) {
    if (!warned) {
      warned = true
      logger.warn(
        "SMTP_URL is not set: email is kept in the outbox and not sent"
      )
    }
    await prisma.emailOutbox.create({
      data: {
        ...message,
        lastError: "SMTP_URL is not set",
      },
    })
    return
  }
  try {
    await send(message)
  } catch (error) {
    await prisma.emailOutbox.create({
      data: { ...message, lastError: String(error) },
    })
    logger.error("email kept to send again", error)
  }
}

/** Tries once more every kept message that still has attempts left. For a scheduled run. */
export async function retryFailedEmails(limit = 100) {
  // nothing can be sent, and a try would only use up the attempts
  if (!send) return { checked: 0, sent: 0 }
  const waiting = await prisma.emailOutbox.findMany({
    where: { attempts: { lt: MAX_ATTEMPTS } },
    orderBy: { createdAt: "asc" },
    take: limit,
  })

  let sent = 0
  for (const {
    id,
    to,
    subject,
    html,
    text,
    attempts,
  } of waiting) {
    try {
      await send({ to, subject, html, text })
      await prisma.emailOutbox.delete({ where: { id } })
      sent += 1
    } catch (error) {
      await prisma.emailOutbox.update({
        where: { id },
        data: {
          attempts: attempts + 1,
          lastError: String(error),
        },
      })
      if (attempts + 1 >= MAX_ATTEMPTS)
        logger.error(
          "email gave up after repeated failures",
          error
        )
    }
  }
  return { checked: waiting.length, sent }
}
