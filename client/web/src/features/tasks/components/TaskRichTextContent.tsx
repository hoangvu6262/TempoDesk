import { createElement, Fragment, type ReactNode } from 'react'
import {
  getEditorDocument,
  RICH_TEXT_MARKS,
  RICH_TEXT_NODES,
} from '../task-rich-text'

type TaskRichTextContentProps = {
  value: string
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

export function TaskRichTextContent({ value }: TaskRichTextContentProps) {
  return (
    <div className="td-task-rich-text">
      {renderNode(getEditorDocument(value), 0)}
    </div>
  )
}
