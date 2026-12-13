import type { Metadata, Viewport } from "next";
import { existsSync } from "node:fs";
import "./globals.css";
import { Sparkles } from "lucide-react";
import { BridgeProvider } from "@/components/bridge-provider";
import { Toaster } from "@/components/ui/sonner";
import { InstallApp } from "@/components/install-app";
import { homePath } from "@/lib/app-path";

const appName = "PatternCraft";

export const metadata: Metadata = {
  title: appName,
  description: "Создавайте схемы для вышивки крестиком из фото с палитрой DMC.",
  applicationName: appName,
  manifest: `${homePath}manifest.webmanifest`,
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
    <html lang="ru" className="font-sans">
      <body className="antialiased min-h-screen bg-background flex flex-col">
        <BridgeProvider />
        <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md">
          <div className="container mx-auto px-4 h-14 flex items-center">
            <a
              href={homePath}
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Sparkles className="h-4 w-4" />
              </div>
              {appName}
            </a>
            {(process.env.NODE_ENV === "production" ||
              existsSync("public/dev-sw.js")) && <InstallApp />}
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t">
          <div className="container mx-auto flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 py-6 text-center text-xs text-muted-foreground">
            <span>
              © {new Date().getFullYear()} {appName}
            </span>
            <span>
              Цвета по данным{" "}
              <a
                className="underline"
                href="https://github.com/makebead/craft-color-codes"
                title="craft-color-codes"
                target="_blank"
                rel="noreferrer"
              >
                MakeBead
              </a>{" "}
              (
              <a
                className="underline"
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
      </body>
    </html>
  );
}
