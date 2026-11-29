import { Toast } from '@base-ui/react/toast'
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleX,
  IconX,
} from '@tabler/icons-react'
import { IconButton } from '../ui'
import './AppToasts.scss'

const toastIcons: Partial<Record<string, typeof IconCircleCheck>> = {
  success: IconCircleCheck,
  error: IconCircleX,
  warning: IconAlertTriangle,
}

export function AppToasts() {
  const { toasts } = Toast.useToastManager()

  return (
    <Toast.Portal>
      <Toast.Viewport className="td-app-toasts">
        {toasts.map((toast) => {
          const StatusIcon = toast.type ? toastIcons[toast.type] : undefined
          return (
            <Toast.Root className="td-app-toast" key={toast.id} toast={toast}>
              {StatusIcon && (
                <StatusIcon className="td-app-toast__icon" aria-hidden="true" />
              )}
              <Toast.Title className="td-app-toast__title" render={<span />} />
              <Toast.Close
                aria-hidden={false}
                render={
                  <IconButton size="small" aria-label="Dismiss notification" />
                }
              >
                <IconX aria-hidden="true" />
              </Toast.Close>
            </Toast.Root>
          )
        })}
      </Toast.Viewport>
    </Toast.Portal>
  )
}
