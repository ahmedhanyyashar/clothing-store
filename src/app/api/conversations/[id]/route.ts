import { NextResponse } from "next/server"

import {
  deleteConversation,
  getConversation,
} from "@/features/assistant/conversations"
import { getSession } from "@/features/auth/session"
import { problemResponse } from "@/lib/problem"

type Context = { params: Promise<{ id: string }> }

export async function GET(
  _request: Request,
  { params }: Context
) {
  const session = await getSession()
  if (!session) return problemResponse(401)
  const conversation = await getConversation(
    session.user.id,
    (await params).id
  )
  return conversation
    ? NextResponse.json(conversation)
    : problemResponse(404)
}

export async function DELETE(
  _request: Request,
  { params }: Context
) {
  const session = await getSession()
  if (!session) return problemResponse(401)
  const deleted = await deleteConversation(
    session.user.id,
    (await params).id
  )
  return deleted
    ? new NextResponse(null, { status: 204 })
    : problemResponse(404)
}
