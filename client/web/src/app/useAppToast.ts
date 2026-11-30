import { Toast } from '@base-ui/react/toast'
import { useCallback } from 'react'

export function useAppToast() {
  const { add } = Toast.useToastManager()

  return useCallback(
    (title: string | undefined, type: 'success' | 'error' | 'warning') => {
      if (title)
        add({ title, type, priority: type === 'success' ? 'low' : 'high' })
    },
    [add],
  )
}
