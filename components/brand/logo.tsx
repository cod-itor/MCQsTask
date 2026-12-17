import { cn } from "@/lib/utils"

/** The fastiMQ mark: a lightning bolt ("fast") on the brand gradient. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id="fastimq-mark" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563eb" />
          <stop offset="1" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#fastimq-mark)" />
      <path d="M36.5 9 16 36h13.5l-3 19L48 27.5H34.5L36.5 9Z" fill="#fff" />
    </svg>
  )
}

/** The fastiMQ wordmark: "fasti" plus "MQ" in the brand gradient. */
export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <LogoMark className={markClassName} />
      <span className="text-xl leading-none">
        fasti
        <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-400">
          MQ
        </span>
      </span>
    </span>
  )
}
