import {
  IconBold,
  IconCode,
  IconItalic,
  IconList,
  IconListNumbers,
  IconStrikethrough,
  IconUnderline,
} from '@tabler/icons-react'
import {
  EditorContent,
  Node,
  useEditor,
  type ChainedCommands,
} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useRef } from 'react'
import { getEditorDocument, saveTaskRichText } from '../task-rich-text'
import { TaskPerson } from './TaskPerson'
import type { TaskRichTextEditorProps } from './TaskRichTextEditor'

const extensions = [
  StarterKit.configure({
    blockquote: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    link: false,
  }),
  Node.create({
    name: 'mention',
    inline: true,
    group: 'inline',
    atom: true,
    addAttributes: () => ({ email: { default: '' } }),
    renderHTML: ({ node }) => [
      'span',
      { class: 'td-task-comment-mention', title: node.attrs.email },
      `@${String(node.attrs.email).split('@')[0]}`,
    ],
    renderText: ({ node }) => `@${node.attrs.email}`,
  }),
]

const formats = [
  { label: 'Bold', name: 'bold', icon: IconBold, command: 'toggleBold' },
  {
    label: 'Italic',
    name: 'italic',
    icon: IconItalic,
    command: 'toggleItalic',
  },
  {
    label: 'Underline',
    name: 'underline',
    icon: IconUnderline,
    command: 'toggleUnderline',
  },
  {
    label: 'Strikethrough',
    name: 'strike',
    icon: IconStrikethrough,
    command: 'toggleStrike',
  },
  { label: 'Inline code', name: 'code', icon: IconCode, command: 'toggleCode' },
  {
    label: 'Bulleted list',
    name: 'bulletList',
    icon: IconList,
    command: 'toggleBulletList',
  },
  {
    label: 'Numbered list',
    name: 'orderedList',
    icon: IconListNumbers,
    command: 'toggleOrderedList',
  },
] as const satisfies ReadonlyArray<{
  label: string
  name: string
  icon: typeof IconBold
  command: keyof ChainedCommands
}>

export default function TaskRichTextEditorBody({
  id,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  label,
  placeholder,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  mentionOptions,
}: TaskRichTextEditorProps) {
  const editorValue = useRef(value)
  const editor = useEditor({
    extensions,
    content: getEditorDocument(value),
    editable: !disabled,
    autofocus: autoFocus,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => {
      const nextValue = saveTaskRichText(editor.getJSON()) || editor.getText()
      editorValue.current = nextValue
      onChange(nextValue)
    },
  })

  useEffect(() => {
    if (!editor) return
    editor.setOptions({
      editorProps: {
        attributes: {
          ...(id && { id }),
          role: 'textbox',
          'aria-label': label,
          'aria-multiline': 'true',
          ...(describedBy && { 'aria-describedby': describedBy }),
          ...(invalid && { 'aria-invalid': 'true' }),
          ...(disabled && { 'aria-disabled': 'true' }),
        },
      },
    })
    editor.setEditable(!disabled, false)
  }, [editor, id, label, describedBy, invalid, disabled])

  useEffect(() => {
    if (!editor || editorValue.current === value) return
    editorValue.current = value
    editor.commands.setContent(getEditorDocument(value), { emitUpdate: false })
  }, [editor, value])

  const cursor = editor?.state.selection
  const mentionQuery =
    cursor?.empty && mentionOptions
      ? /(?:^|\s)@([\w.@+-]*)$/.exec(
          cursor.$from.parent.textBetween(
            0,
            cursor.$from.parentOffset,
            ' ',
            ' ',
          ),
        )?.[1]
      : undefined
  const suggestions =
    mentionQuery === undefined
      ? []
      : (mentionOptions ?? [])
          .filter((email) =>
            email.toLowerCase().includes(mentionQuery.toLowerCase()),
          )
          .slice(0, 6)

  return (
    <div className="td-task-rich-editor">
      <div
        className="td-task-rich-editor__tools"
        role="group"
        aria-label={`${label} formatting`}
      >
        {formats.map(({ label, name, icon: Icon, command }) => (
          <button
            key={name}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={editor?.isActive(name) ?? false}
            disabled={disabled || !editor}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus()[command]().run()}
          >
            <Icon aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="td-task-rich-editor__body">
        {editor?.isEmpty && placeholder && (
          <span className="td-task-rich-editor__placeholder" aria-hidden="true">
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} className="td-task-rich-text" />
        {suggestions.length > 0 && editor && cursor && (
          <div
            className="td-task-rich-editor__mentions"
            role="group"
            aria-label="Mention a workspace member"
          >
            {suggestions.map((email) => (
              <button
                key={email}
                type="button"
                disabled={disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .insertContentAt(
                      {
                        from: cursor.from - (mentionQuery?.length ?? 0) - 1,
                        to: cursor.from,
                      },
                      [
                        { type: 'mention', attrs: { email } },
                        { type: 'text', text: ' ' },
                      ],
                    )
                    .run()
                }
              >
                <TaskPerson email={email} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
