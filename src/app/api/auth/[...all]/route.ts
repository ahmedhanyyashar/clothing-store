import { toNextJsHandler } from "better-auth/next-js"

import { answer } from "@/features/auth/answer"
import { auth } from "@/features/auth/auth"

const handlers = toNextJsHandler(auth)

export const GET = (request: Request) =>
  answer(handlers.GET, request)
export const POST = (request: Request) =>
  answer(handlers.POST, request)
