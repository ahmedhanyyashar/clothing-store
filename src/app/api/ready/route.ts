import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"
import { problemResponse } from "@/lib/problem"

// Readiness: can this instance serve requests that need the database? Kept
// apart from /api/health so a database outage takes an instance out of
// rotation without getting it killed and replaced.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`
    return Response.json({ status: "ok" })
  } catch (error) {
    logger.error("readiness check failed", error)
    return problemResponse(
      503,
      "The database is unavailable."
    )
  }
}
