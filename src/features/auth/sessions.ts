import { headers } from "next/headers"

import { auth } from "@/features/auth/auth"

export type DeviceSession = {
  id: string
  device: string
  ipAddress: string | null
  createdAt: Date
  current: boolean
}

/** "Chrome on Windows", read from the browser's own description of itself. */
export function describeDevice(userAgent: string | null) {
  if (!userAgent) return "Unknown device"
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Browser"
  const system = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad/.test(userAgent)
      ? "iOS"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : null
  return system ? `${browser} on ${system}` : browser
}

/**
 * The signed-in user's open sessions, newest first. The session tokens stay on
 * the server: the browser gets an id, and the actions look the token up again.
 */
export async function listDeviceSessions(): Promise<
  DeviceSession[]
> {
  const requestHeaders = await headers()
  const [sessions, current] = await Promise.all([
    auth.api.listSessions({ headers: requestHeaders }),
    auth.api.getSession({ headers: requestHeaders }),
  ])
  return sessions
    .map((session) => ({
      id: session.id,
      device: describeDevice(session.userAgent ?? null),
      ipAddress: session.ipAddress ?? null,
      createdAt: session.createdAt,
      current: session.id === current?.session.id,
    }))
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime()
    )
}
