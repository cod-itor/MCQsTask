import { Fragment, type ReactNode } from "react"

/**
 * Puts elements into a translated sentence, so word order stays the translator's:
 * `rich(t("auth.noAccount"), { link: <Link href="/register">{t("auth.createOne")}</Link> })`
 * with the message "Don't have an account? {link}".
 */
export function rich(message: string, parts: Record<string, ReactNode>): ReactNode {
  const pieces = message.split(/(\{\w+\})/g)
  return pieces.map((piece, i) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1]
    const node = name && name in parts ? parts[name] : piece
    return <Fragment key={i}>{node}</Fragment>
  })
}
