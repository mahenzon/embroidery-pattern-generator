import type { Metadata, Viewport } from "next";
import { existsSync } from "node:fs";
import "./globals.css";
import { CodeXml, X } from "lucide-react";
import { BridgeProvider } from "@/components/bridge-provider";
import { Toaster } from "@/components/ui/sonner";
import { Help } from "@/components/landing/help";
import { InstallApp } from "@/components/install-app";
import {
  ColorCredit,
  LanguageLink,
  LanguageProvider,
  LanguageSwitch,
  SourceLabel,
} from "@/components/language";
import { homePath } from "@/lib/app-path";

const appName = "PatternCraft";

export const metadata: Metadata = {
  title: appName,
  applicationName: appName,
  icons: {
    icon: `${homePath}icon.svg`,
    apple: `${homePath}icons/stitch-180.png`,
  },
  appleWebApp: { capable: true, title: appName, statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#fcf9f4" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="font-sans">
      <body className="flex min-h-screen flex-col bg-background antialiased">
        <BridgeProvider />
        <LanguageProvider>
          <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-md">
            <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center gap-1 px-5 max-[380px]:px-2 sm:min-h-16 sm:px-8">
              <LanguageLink
                href={homePath}
                className="flex min-h-11 items-center gap-2 rounded-lg font-serif text-xl font-bold tracking-tight hover:text-primary max-[360px]:gap-1 max-[360px]:text-base sm:gap-3 sm:text-2xl"
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 max-[360px]:size-7 shrink-0 grid-cols-2 grid-rows-2 rounded-lg bg-primary p-1 text-primary-foreground sm:size-9"
                >
                  {[0, 1, 2, 3].map((stitch) => (
                    <X key={stitch} className="size-full" strokeWidth={4} />
                  ))}
                </span>
                {appName}
              </LanguageLink>
              <div className="ml-auto flex items-center sm:gap-2">
                <Help />
                {(process.env.NODE_ENV === "production" ||
                  existsSync("public/dev-sw.js")) && <InstallApp />}
                <LanguageSwitch />
              </div>
            </div>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="border-t">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-4 text-center text-xs leading-5 text-muted-foreground sm:justify-between sm:px-8">
              <div className="flex flex-wrap items-center justify-center gap-x-4">
                <span>
                  © {new Date().getFullYear()} {appName}
                </span>
                <a
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-sm font-medium underline-offset-4 hover:text-primary hover:underline"
                  href="https://github.com/mahenzon/embroidery-pattern-generator"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <CodeXml aria-hidden className="size-4" />
                  <SourceLabel />
                </a>
              </div>
              <span>
                <ColorCredit />{" "}
                <a
                  className="rounded-sm underline underline-offset-2 hover:text-primary"
                  href="https://github.com/makebead/craft-color-codes"
                  title="craft-color-codes"
                  target="_blank"
                  rel="noreferrer"
                >
                  MakeBead
                </a>{" "}
                (
                <a
                  className="rounded-sm underline underline-offset-2 hover:text-primary"
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY 4.0
                </a>
                )
              </span>
            </div>
          </footer>
          <Toaster richColors position="top-right" />
        </LanguageProvider>
      </body>
    </html>
  );
}
