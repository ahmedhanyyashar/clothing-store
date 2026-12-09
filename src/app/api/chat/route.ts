import { NextResponse } from "next/server"

import { handleChat } from "@/features/assistant/chat"
import { assistantEnabled } from "@/features/assistant/model"
import { getSession } from "@/features/auth/session"

export async function POST(request: Request) {
  if (!assistantEnabled())
    return new NextResponse(null, { status: 404 })

  const session = await getSession()
  return handleChat(request, session?.user ?? null)
}
