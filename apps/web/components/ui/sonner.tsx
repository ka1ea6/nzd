"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      // A dark, compact snackbar: quiet next to the light UI, gone in a few seconds.
      duration={4000}
      style={
        {
          "--normal-bg": "#171a2b",
          "--normal-text": "#ffffff",
          "--normal-border": "transparent",
          "--border-radius": "0.75rem",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast gap-3! px-4! py-3! shadow-lg!",
          title: "font-semibold!",
          description: "text-white/70! text-xs!",
          actionButton:
            "h-8! bg-white/15! px-3! font-semibold! text-sm! text-white!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
