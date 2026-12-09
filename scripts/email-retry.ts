// pnpm email:retry
//
// Run by an operator (or on a schedule), against the database in DATABASE_URL
// and the mail server in SMTP_URL. Tries again every message that could not be
// delivered and is still waiting in the outbox.
import { prisma } from "@/lib/db/client"
import { retryFailedEmails } from "@/lib/email/mailer"

retryFailedEmails()
  .then(({ checked, sent }) =>
    console.log(
      `Sent ${sent} of ${checked} waiting emails.`
    )
  )
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
