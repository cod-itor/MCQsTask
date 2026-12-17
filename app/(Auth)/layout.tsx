import type React from "react"
import { DarkModeProvider } from "@/lib/dark-mode-context"

export default function AuthLayout({
    children,
}: Readonly<{
    children: React.ReactNode
}>) {
    return (
        <DarkModeProvider>
            <div className="min-h-screen bg-background text-foreground">
                {children}
            </div>
        </DarkModeProvider>
    )
}
