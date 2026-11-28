import { lazy, Suspense } from 'react'
import { Spinner } from '../../../ui'

const TaskRichTextEditorBody = lazy(() => import('./TaskRichTextEditorBody'))

export type TaskRichTextEditorProps = {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
  label: string
  placeholder?: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  autoFocus?: boolean
}

export function TaskRichTextEditor(props: TaskRichTextEditorProps) {
  return (
    <Suspense fallback={<Spinner size="small" aria-label="Loading editor" />}>
      <TaskRichTextEditorBody {...props} />
    </Suspense>
  )
}
