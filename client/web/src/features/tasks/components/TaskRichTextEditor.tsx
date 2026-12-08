import { lazy, Suspense } from 'react'
import { Skeleton } from '../../../ui'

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
  mentionOptions?: string[]
}

export function TaskRichTextEditor(props: TaskRichTextEditorProps) {
  return (
    <Suspense fallback={<Skeleton label="Loading editor" layout="form" />}>
      <TaskRichTextEditorBody {...props} />
    </Suspense>
  )
}
