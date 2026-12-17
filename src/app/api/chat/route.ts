import { handleChat } from "@/features/assistant/chat"
import { assistantEnabled } from "@/features/assistant/model"
import { getSession } from "@/features/auth/session"
import { problemResponse } from "@/lib/problem"

export async function POST(request: Request) {
  if (!assistantEnabled()) return problemResponse(404)

  const session = await getSession()
  return handleChat(request, session?.user ?? null)
}
