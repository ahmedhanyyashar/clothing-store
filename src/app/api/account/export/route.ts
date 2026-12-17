import { exportAccountData } from "@/features/account/export"
import { getSession } from "@/features/auth/session"
import { problemResponse } from "@/lib/problem"

/** The signed-in user's own data as a JSON file. */
export async function GET() {
  const session = await getSession()
  if (!session) return problemResponse(401)

  return new Response(
    JSON.stringify(
      await exportAccountData(session.user),
      null,
      2
    ),
    {
      headers: {
        "content-type": "application/json",
        "content-disposition":
          'attachment; filename="clothing-store-data.json"',
        "cache-control": "no-store",
      },
    }
  )
}
