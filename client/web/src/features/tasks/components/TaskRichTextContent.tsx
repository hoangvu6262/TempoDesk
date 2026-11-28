import { createElement, Fragment, type ReactNode } from 'react'
import {
  getEditorDocument,
  RICH_TEXT_MARKS,
  RICH_TEXT_NODES,
} from '../task-rich-text'

type TaskRichTextContentProps = {
  value: string
  id?: string
  collapsed?: boolean
}

type RichTextNode = ReturnType<typeof getEditorDocument>

function renderNode(node: RichTextNode, key: number): ReactNode {
  if (node.type === 'text') {
    if (!node.marks?.length) return node.text
    const marked = node.marks.reduce<ReactNode>(
      (text, mark) => createElement(RICH_TEXT_MARKS[mark.type], null, text),
      node.text,
    )
    return <Fragment key={key}>{marked}</Fragment>
  }
  if (node.type === 'doc') return node.content?.map(renderNode)
  if (node.type === 'hardBreak') return <br key={key} />
  return createElement(
    RICH_TEXT_NODES[node.type],
    { key },
    node.content?.map(renderNode),
  )
}

export function TaskRichTextContent({
  value,
  id,
  collapsed = false,
}: TaskRichTextContentProps) {
  return (
    <div
      id={id}
      className={`td-task-rich-text${collapsed ? ' td-task-rich-text--collapsed' : ''}`}
    >
      {renderNode(getEditorDocument(value), 0)}
    </div>
  )
}
