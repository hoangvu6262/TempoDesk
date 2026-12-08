import { createElement, Fragment, type ReactNode } from 'react'
import {
  getEditorDocument,
  RICH_TEXT_MARKS,
  RICH_TEXT_NODES,
} from '../task-rich-text'
import { TaskPerson } from './TaskPerson'

type TaskRichTextContentProps = {
  value: string
}

type RichTextNode = ReturnType<typeof getEditorDocument>

function renderNode(node: RichTextNode, key: number): ReactNode {
  if (node.type === 'mention') {
    return (
      node.attrs && (
        <span key={key} className="td-task-comment-mention">
          <TaskPerson email={node.attrs.email} />
        </span>
      )
    )
  }
  if (node.type === 'text') {
    if (!node.marks?.length) return <Fragment key={key}>{node.text}</Fragment>
    const marked = node.marks.reduce<ReactNode>(
      (text, mark) => createElement(RICH_TEXT_MARKS[mark.type], null, text),
      node.text,
    )
    return <Fragment key={key}>{marked}</Fragment>
  }
  if (node.type === 'doc')
    return node.content?.map((child, index) => renderNode(child, index))
  if (node.type === 'hardBreak') return <br key={key} />
  return createElement(
    RICH_TEXT_NODES[node.type],
    { key },
    node.content?.map((child, index) => renderNode(child, index)),
  )
}

export function TaskRichTextContent({ value }: TaskRichTextContentProps) {
  return (
    <div className="td-task-rich-text">
      {renderNode(getEditorDocument(value), 0)}
    </div>
  )
}
