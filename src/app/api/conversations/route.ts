import { NextResponse } from "next/server"

import { getSession } from "@/features/auth/session"
import { listConversations } from "@/lib/assistant/conversations"

/** The signed-in shopper's chats, newest first. */
export async function GET() {
  const session = await getSession()
  if (!session)
    return new NextResponse(null, { status: 401 })
  return NextResponse.json(
    await listConversations(session.user.id)
  )
}
