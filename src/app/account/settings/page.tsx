import type { Metadata } from "next"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  hasPassword,
  requireUser,
} from "@/features/auth/session"
import { listDeviceSessions } from "@/features/auth/sessions"

import { ChangePasswordForm } from "./change-password-form"
import { DeleteAccount } from "./delete-account"
import { SessionsList } from "./sessions-list"

export const metadata: Metadata = { title: "Settings" }

export default async function SettingsPage() {
  const user = await requireUser("/account/settings")
  const withPassword = await hasPassword(user.id)
  const sessions = await listDeviceSessions()

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>
            {withPassword
              ? "Use a password you do not use anywhere else."
              : "You sign in with Google, so there is no password to change."}
          </CardDescription>
        </CardHeader>
        {withPassword && (
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Devices</CardTitle>
          <CardDescription>
            Where you are signed in. Sign out a device you
            do not recognise, then change your password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SessionsList sessions={sessions} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>
            Download your name, email, addresses and orders
            as a file.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <a href="/api/account/export" download>
              Download my data
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delete account</CardTitle>
          <CardDescription>
            This permanently removes your account and
            personal data. It cannot be undone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccount withPassword={withPassword} />
        </CardContent>
      </Card>
    </>
  )
}
