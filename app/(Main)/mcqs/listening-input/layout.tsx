"use client"

import type React from "react"
import { ActiveSetContentGate } from "@/lib/active-set-gate"

// The open file's content is loaded on demand: skeleton until it's here.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <ActiveSetContentGate kind="listening">{children}</ActiveSetContentGate>
}
