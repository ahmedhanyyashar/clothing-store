"use client"

import { type UIMessage } from "ai"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { authClient } from "@/features/auth/client"

import { ChatHistory } from "./ChatHistory"
import { ChatSession } from "./ChatSession"

type Open = {
  key: number
  id?: string
  messages?: UIMessage[]
}

export function ChatPanel() {
  const { data } = authClient.useSession()
  const signedIn = Boolean(data)
  const [view, setView] = useState<"chat" | "history">(
    "chat"
  )
  const [open, setOpen] = useState<Open>({ key: 0 })

  async function openChat(id: string) {
    const response = await fetch(`/api/conversations/${id}`)
    if (!response.ok) {
      toast.error("That conversation could not be opened.")
      return
    }
    const chat = (await response.json()) as {
      messages: UIMessage[]
    }
    setOpen((current) => ({
      key: current.key + 1,
      id,
      messages: chat.messages,
    }))
    setView("chat")
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {signedIn && (
        <div className="flex gap-2 border-b border-border px-4 py-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen((current) => ({
                key: current.key + 1,
              }))
              setView("chat")
            }}
          >
            New chat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={view === "history"}
            onClick={() =>
              setView(
                view === "history" ? "chat" : "history"
              )
            }
          >
            History
          </Button>
        </div>
      )}
      {view === "history" ? (
        <ChatHistory onOpen={(id) => void openChat(id)} />
      ) : (
        <ChatSession
          key={open.key}
          initialId={open.id}
          initialMessages={open.messages}
        />
      )}
      <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
        Messages go to Google&apos;s Gemini.
        {signedIn
          ? " Your conversations are saved to your account."
          : " Sign in to keep your conversations."}{" "}
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
      </p>
    </div>
  )
}
