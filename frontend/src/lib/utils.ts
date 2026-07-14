import * as React from "react"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Bridge the shadcn `asChild` convention onto Base UI's `render` prop.
 * Returns the element to pass as `render`, or undefined to render normally.
 */
export function asChildRender(
  asChild: boolean | undefined,
  render: unknown,
  children: React.ReactNode,
): React.ReactElement | undefined {
  if (render) return render as React.ReactElement
  if (asChild && React.isValidElement(children)) return children as React.ReactElement
  return undefined
}
