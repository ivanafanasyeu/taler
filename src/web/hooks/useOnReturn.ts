import { useEffect } from 'react'

/** Runs when the user comes back to the page, for example from another tab or app. */
export function useOnReturn(run: () => void) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run])
}
