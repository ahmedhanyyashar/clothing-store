import type { Metadata } from "next"
import { ThemeProvider } from "next-themes"
import { Poppins } from "next/font/google"
import { headers } from "next/headers"
import { NuqsAdapter } from "nuqs/adapters/next/app"

import "./globals.css"

import { Footer } from "@/components/layout/Footer"
import { Header } from "@/components/layout/Header"
import { HydrationMarker } from "@/components/layout/HydrationMarker"
import { Toaster } from "@/components/ui/sonner"
import { env } from "@/env"
import { ChatWidget } from "@/features/assistant/components/ChatWidget"
import { assistantEnabled } from "@/features/assistant/model"
import { CartSession } from "@/features/cart/components/CartSession"
import { Analytics } from "@/features/consent/components/Analytics"
import { ConsentBanner } from "@/features/consent/components/ConsentBanner"
import { Visitors } from "@/features/consent/components/Visitors"

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
})

export const metadata: Metadata = {
  // makes every relative canonical and social-image URL absolute
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: {
    default: "Clothing Store",
    template: "%s | Clothing Store",
  },
  description:
    "Shop men's, women's and kids' clothing: tees, shirts, jeans, jackets, hoodies and sneakers.",
  openGraph: {
    siteName: "Clothing Store",
    type: "website",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image" },
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // each response has its own Content-Security-Policy nonce (see proxy.ts); reading
  // it also makes every page render per request, which a nonce requires
  const nonce =
    (await headers()).get("x-nonce") ?? undefined

  return (
    // next-themes sets the theme class on <html> before hydration
    <html
      lang="en"
      className={poppins.variable}
      suppressHydrationWarning
    >
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
        >
          <NuqsAdapter>
            <CartSession />
            <Visitors />
            <HydrationMarker />
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow focus:ring-2 focus:ring-ring"
            >
              Skip to main content
            </a>
            <Header />
            <main
              id="main"
              tabIndex={-1}
              className="flex-1 outline-none"
            >
              {children}
            </main>
            <Footer />
            {assistantEnabled() && <ChatWidget />}
            <Toaster />
            {(env.NEXT_PUBLIC_GA_ID ||
              env.NEXT_PUBLIC_POSTHOG_KEY) && (
              <ConsentBanner />
            )}
            <Analytics
              id={env.NEXT_PUBLIC_GA_ID}
              nonce={nonce}
            />
          </NuqsAdapter>
        </ThemeProvider>
      </body>
    </html>
  )
}
