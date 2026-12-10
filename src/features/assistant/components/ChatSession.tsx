"use client"

import { useChat } from "@ai-sdk/react"
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai"
import { Loader2 } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { track } from "@/lib/analytics"

import {
  CART_TOOLS,
  CartToolError,
  runCartTool,
  type CartToolName,
} from "./cart-tools"
import { ChatMessage } from "./ChatMessage"

const isCartTool = (name: string): name is CartToolName =>
  (CART_TOOLS as readonly string[]).includes(name)

/** One conversation: its messages, the box to write in, and the tools that change the cart in this browser. */
export function ChatSession({
  initialId,
  initialMessages,
}: {
  initialId?: string
  initialMessages?: UIMessage[]
}) {
  const [text, setText] = useState("")
  // the server names a conversation on its first reply; later requests reuse it
  const conversationId = useRef(initialId)

  // the callbacks run on send and on reply, never while rendering
  /* eslint-disable react-hooks/refs */
  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        fetch: async (input, init) => {
          const response = await fetch(input, init)
          const id = response.headers.get(
            "x-conversation-id"
          )
          if (id) conversationId.current = id
          return response
        },
        prepareSendMessagesRequest: ({ messages }) => ({
          body: { id: conversationId.current, messages },
        }),
      })
  )
  /* eslint-enable react-hooks/refs */

  const { messages, sendMessage, status, addToolOutput } =
    useChat({
      messages: initialMessages,
      transport,
      sendAutomaticallyWhen:
        lastAssistantMessageIsCompleteWithToolCalls,
      async onToolCall({ toolCall }) {
        if (
          toolCall.dynamic ||
          !isCartTool(toolCall.toolName)
        )
          return
        const { toolName, toolCallId, input } = toolCall
        try {
          const output = await runCartTool(toolName, input)
          if (toolName === "addToCart") {
            toast.success("Added to your cart.")
          }
          addToolOutput({
            tool: toolName,
            toolCallId,
            output,
          })
        } catch (error) {
          addToolOutput({
            tool: toolName,
            toolCallId,
            state: "output-error",
            errorText:
              error instanceof CartToolError
                ? error.message
                : "That did not work.",
          })
        }
      },
    })

  const busy =
    status === "submitted" || status === "streaming"

  return (
    <>
      <div
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Ask me to find products, put something in your
            cart, or look up an order.
          </p>
        )}
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {status === "submitted" && (
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            aria-label="Waiting for a reply"
          />
        )}
        {status === "error" && (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            Something went wrong. Please try again in a
            moment.
          </p>
        )}
      </div>
      <form
        className="flex gap-2 border-t border-border p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim() || busy) return
          track("assistant_message_sent", {})
          void sendMessage({ text })
          setText("")
        }}
      >
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={1000}
          placeholder="Ask about the shop"
          aria-label="Your message"
        />
        <Button type="submit" disabled={busy}>
          Send
        </Button>
      </form>
    </>
  )
}
