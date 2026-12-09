"use client"

import { Trash2 } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

export type Saved = { id: string; title: string | null }

/** The shopper's saved conversations, to reopen or delete. */
export function ChatHistory({
  onOpen,
}: {
  onOpen: (id: string) => void
}) {
  const [chats, setChats] = useState<Saved[] | null>(null)

  useEffect(() => {
    let stale = false
    fetch("/api/conversations")
      .then((response) =>
        response.ok ? response.json() : []
      )
      .then((rows: Saved[]) => {
        if (!stale) setChats(rows)
      })
      .catch(() => {
        if (!stale) setChats([])
      })
    return () => {
      stale = true
    }
  }, [])

  async function remove(id: string) {
    const response = await fetch(
      `/api/conversations/${id}`,
      {
        method: "DELETE",
      }
    )
    if (response.ok) {
      setChats(
        (rows) =>
          rows?.filter((row) => row.id !== id) ?? null
      )
      toast.success("Conversation deleted.")
    }
  }

  if (!chats) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Loading…
      </p>
    )
  }
  if (chats.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        No saved conversations yet.
      </p>
    )
  }
  return (
    <ul className="flex-1 space-y-1 overflow-y-auto p-4">
      {chats.map((chat) => (
        <li
          key={chat.id}
          className="flex items-center gap-2"
        >
          <Button
            variant="ghost"
            className="min-w-0 flex-1 justify-start"
            onClick={() => onOpen(chat.id)}
          >
            <span className="truncate">
              {chat.title ?? "New chat"}
            </span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Delete conversation"
            aria-label={`Delete conversation ${chat.title ?? "New chat"}`}
            onClick={() => void remove(chat.id)}
          >
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  )
}
