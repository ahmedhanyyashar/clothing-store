import { NextResponse } from "next/server"

import { listConversations } from "@/features/assistant/conversations"
import { getSession } from "@/features/auth/session"
import { problemResponse } from "@/lib/problem"

/** The signed-in shopper's chats, newest first. */
export async function GET() {
  const session = await getSession()
  if (!session) return problemResponse(401)
  return NextResponse.json(
    await listConversations(session.user.id)
  )
}
