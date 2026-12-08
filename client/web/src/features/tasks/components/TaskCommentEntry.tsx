import { Popover } from '@base-ui/react/popover'
import {
  IconArrowBackUp,
  IconMoodPlus,
  IconPencil,
  IconThumbUp,
} from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { TaskComment } from '../../../api/task-api'
import { Button, IconButton } from '../../../ui'
import { TaskPerson } from './TaskPerson'
import { TaskRichTextContent } from './TaskRichTextContent'

const reactions = [
  { id: 'like', label: 'Like', symbol: '👍' },
  { id: 'heart', label: 'Heart', symbol: '❤️' },
  { id: 'celebrate', label: 'Celebrate', symbol: '🎉' },
]
const date = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

type Props = {
  comment: TaskComment
  replies?: TaskComment[]
  disabled: boolean
  onReply?: (comment: TaskComment) => void
  onEdit?: (comment: TaskComment) => void
  editing?: { id: string; editor: ReactNode }
  onReact?: (comment: TaskComment, reaction: string) => void
  replyToId?: string
  replyEditor?: ReactNode
}

export function TaskCommentEntry({
  comment,
  replies,
  disabled,
  onReply,
  onEdit,
  editing,
  onReact,
  replyToId,
  replyEditor,
}: Props) {
  const reactionFor = (id: string) =>
    comment.reactions?.find(({ emoji }) => emoji === id)
  return (
    <li data-entry="comment">
      <div className="td-task-details__row">
        <TaskPerson email={comment.authorEmail} />
        <time dateTime={comment.createdAt}>
          {date.format(new Date(comment.createdAt))}
        </time>
      </div>
      <div className="td-task-details__comment-body">
        {editing?.id === comment.id ? (
          editing.editor
        ) : (
          <TaskRichTextContent value={comment.body} />
        )}
        {editing?.id !== comment.id && (
          <div className="td-task-details__comment-actions">
            {onReply && (
              <IconButton
                size="small"
                aria-label="Reply"
                title="Reply"
                disabled={disabled}
                onClick={() => onReply(comment)}
              >
                <IconArrowBackUp />
              </IconButton>
            )}
            {comment.isAuthor && onEdit && (
              <IconButton
                size="small"
                aria-label="Edit comment"
                title="Edit comment"
                disabled={disabled}
                onClick={() => onEdit(comment)}
              >
                <IconPencil />
              </IconButton>
            )}
            {onReact && (
              <>
                <IconButton
                  size="small"
                  aria-label="Like"
                  title="Like"
                  disabled={disabled}
                  aria-pressed={reactionFor('like')?.reacted ?? false}
                  onClick={() => onReact(comment, 'like')}
                >
                  <IconThumbUp />
                </IconButton>
                <Popover.Root>
                  <Popover.Trigger
                    render={
                      <IconButton
                        size="small"
                        aria-label="Add reaction"
                        title="Add reaction"
                        disabled={disabled}
                      />
                    }
                  >
                    <IconMoodPlus />
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner
                      className="td-task-details__field-positioner"
                      align="start"
                      sideOffset={4}
                    >
                      <Popover.Popup className="td-task-details__reaction-picker">
                        {reactions.map(({ id, label, symbol }) => (
                          <Popover.Close
                            key={id}
                            render={
                              <Button
                                size="small"
                                variant="ghost"
                                aria-label={label}
                                aria-pressed={reactionFor(id)?.reacted ?? false}
                                onClick={() => onReact(comment, id)}
                              />
                            }
                          >
                            {symbol}
                          </Popover.Close>
                        ))}
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </>
            )}
            {reactions.map(({ id, label, symbol }) => {
              const reaction = reactionFor(id)
              if (!reaction) return null
              return onReact ? (
                <Button
                  key={id}
                  size="small"
                  variant="ghost"
                  aria-label={`${label}, ${reaction.count}`}
                  aria-pressed={reaction.reacted}
                  disabled={disabled}
                  onClick={() => onReact(comment, id)}
                >
                  {symbol} {reaction.count}
                </Button>
              ) : (
                <span key={id} aria-label={`${label}, ${reaction.count}`}>
                  {symbol} {reaction.count}
                </span>
              )
            })}
          </div>
        )}
      </div>
      {replyToId === comment.id && (
        <div className="td-task-details__reply-editor">{replyEditor}</div>
      )}
      {!!replies?.length && (
        <ul className="td-task-details__replies" aria-label="Replies">
          {replies.map((reply) => (
            <TaskCommentEntry
              key={reply.id}
              comment={reply}
              disabled={disabled}
              onReply={onReply}
              onEdit={onEdit}
              editing={editing}
              onReact={onReact}
              replyToId={replyToId}
              replyEditor={replyEditor}
            />
          ))}
        </ul>
      )}
    </li>
  )
}
