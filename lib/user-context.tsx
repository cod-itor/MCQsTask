"use client"

import { createContext, useContext } from "react"

/** The signed-in user's display name (from sign-up), for greetings. */
const UserNameContext = createContext<string | null>(null)

export const UserNameProvider = UserNameContext.Provider

export function useUserName() {
  return useContext(UserNameContext)
}
