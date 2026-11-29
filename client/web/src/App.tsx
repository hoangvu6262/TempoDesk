import { Toast } from '@base-ui/react/toast'
import { AppToasts } from './app/AppToasts'
import { AppRoutes } from './routes/AppRoutes'

export default function App() {
  return (
    <Toast.Provider>
      <AppRoutes />
      <AppToasts />
    </Toast.Provider>
  )
}
