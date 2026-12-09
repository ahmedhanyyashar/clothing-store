"use client"

import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  revokeOtherSessionsAction,
  revokeSessionAction,
} from "@/features/account/actions"
import type { DeviceSession } from "@/features/auth/sessions"

const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
})

/** The devices signed in to this account, each with a way to sign it out. */
export function SessionsList({
  sessions,
}: {
  sessions: DeviceSession[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function signOut(id: string) {
    startTransition(async () => {
      const result = await revokeSessionAction(id)
      if (result.ok) toast.success("Device signed out.")
      router.refresh()
    })
  }

  function signOutOthers() {
    startTransition(async () => {
      await revokeOtherSessionsAction()
      toast.success("Other devices signed out.")
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex items-center justify-between gap-4 py-3"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {session.device}
                {session.current && (
                  <Badge variant="secondary">
                    This device
                  </Badge>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                Signed in {date.format(session.createdAt)}
                {session.ipAddress
                  ? ` · ${session.ipAddress}`
                  : ""}
              </p>
            </div>
            {!session.current && (
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => signOut(session.id)}
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={signOutOthers}
        >
          Sign out all other devices
        </Button>
      )}
    </div>
  )
}
