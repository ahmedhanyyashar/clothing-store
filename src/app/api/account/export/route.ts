import { exportAccountData } from "@/features/account/export"
import { requireUser } from "@/features/auth/session"

/** The signed-in user's own data as a JSON file. */
export async function GET() {
  const user = await requireUser("/account/settings")

  return new Response(
    JSON.stringify(await exportAccountData(user), null, 2),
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
