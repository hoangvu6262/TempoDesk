import { Toast } from '@base-ui/react/toast'
import { IconX } from '@tabler/icons-react'
import { IconButton } from '../ui'
import './AppToasts.scss'

export function AppToasts() {
  const { toasts } = Toast.useToastManager()

  return (
    <Toast.Portal>
      <Toast.Viewport className="td-app-toasts">
        {toasts.map((toast) => (
          <Toast.Root className="td-app-toast" key={toast.id} toast={toast}>
            <Toast.Title render={<span />} />
            <Toast.Close
              aria-hidden={false}
              render={
                <IconButton size="small" aria-label="Dismiss notification" />
              }
            >
              <IconX aria-hidden="true" />
            </Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  )
}
