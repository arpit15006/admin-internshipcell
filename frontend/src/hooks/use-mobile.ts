import * as React from "react"

// 1024, not shadcn's 768: this portal has always switched to its mobile
// navigation below `lg`, and the sidebar has to agree with the navbar about
// which one is on screen.
const MOBILE_BREAKPOINT = 1024
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

// Subscribed to rather than mirrored into state from an effect: the viewport
// is an external store, and reading it through useSyncExternalStore avoids
// the extra render a setState-in-effect costs on every mount.
function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  )
}
