const RICH_TEXT_PREFIX = 'tempodesk:rich-text:v1:'

export const RICH_TEXT_NODES = {
  paragraph: 'p',
  bulletList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
  hardBreak: 'br',
} as const

export const RICH_TEXT_MARKS = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
  strike: 's',
  code: 'code',
} as const

type RichTextNode = {
  type: 'doc' | 'text' | 'mention' | keyof typeof RICH_TEXT_NODES
  text?: string
  attrs?: { email: string }
  content?: RichTextNode[]
  marks?: { type: keyof typeof RICH_TEXT_MARKS }[]
}

function hasKey<T extends object>(
  record: T,
  key: string,
): key is keyof T & string {
  return Object.hasOwn(record, key)
}

function readNode(value: unknown, depth: number): RichTextNode | null {
  if (
    depth > 24 ||
    !value ||
    typeof value !== 'object' ||
    !('type' in value) ||
    typeof value.type !== 'string'
  )
    return null
  const { type } = value
  if (type === 'mention') {
    const attrs = 'attrs' in value ? value.attrs : null
    if (
      !attrs ||
      typeof attrs !== 'object' ||
      !('email' in attrs) ||
      typeof attrs.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+$/.test(attrs.email)
    )
      return null
    return { type, attrs: { email: attrs.email } }
  }
  if (type === 'text') {
    if (!('text' in value) || typeof value.text !== 'string' || !value.text)
      return null
    const marks =
      'marks' in value && Array.isArray(value.marks)
        ? value.marks.flatMap((mark: unknown) => {
            if (
              !mark ||
              typeof mark !== 'object' ||
              !('type' in mark) ||
              typeof mark.type !== 'string' ||
              !hasKey(RICH_TEXT_MARKS, mark.type)
            )
              return []
            return [{ type: mark.type }]
          })
        : []
    return { type, text: value.text, ...(marks.length > 0 && { marks }) }
  }
  if (type === 'hardBreak') return { type }
  if (type !== 'doc' && !hasKey(RICH_TEXT_NODES, type)) return null
  if (type === 'doc' && depth !== 0) return null
  if (!('content' in value) || !Array.isArray(value.content)) return { type }
  const content = value.content.map((child) => readNode(child, depth + 1))
  if (content.some((child) => child === null)) return null
  return { type, content: content.filter((child) => child !== null) }
}

export function readTaskRichText(value: string): RichTextNode | null {
  if (!value.startsWith(RICH_TEXT_PREFIX)) return null
  try {
    const parsed: unknown = JSON.parse(value.slice(RICH_TEXT_PREFIX.length))
    const node = readNode(parsed, 0)
    return node?.type === 'doc' ? node : null
  } catch {
    return null
  }
}

export function getTaskRichTextPlainValue(node: RichTextNode): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'mention') return node.attrs ? `@${node.attrs.email}` : ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content ?? [])
    .map(getTaskRichTextPlainValue)
    .join(node.type === 'paragraph' ? '' : '\n')
}

export function getEditorDocument(value: string): RichTextNode {
  const document = readTaskRichText(value)
  if (document) return document
  const lines = value.split(/\r?\n/)
  const content = lines.flatMap<RichTextNode>((line, index) => [
    ...(index > 0 ? [{ type: 'hardBreak' as const }] : []),
    ...(line ? [{ type: 'text' as const, text: line }] : []),
  ])
  return { type: 'doc', content: [{ type: 'paragraph', content }] }
}

function hasFormatting(node: RichTextNode): boolean {
  return (
    !!node.marks?.length ||
    !['doc', 'paragraph', 'text', 'hardBreak'].includes(node.type) ||
    (node.content ?? []).some(hasFormatting)
  )
}

export function saveTaskRichText(document: unknown): string {
  const node = readNode(document, 0)
  if (!node || node.type !== 'doc') return ''
  const text = getTaskRichTextPlainValue(node).trim()
  if (!text) return ''
  return hasFormatting(node) || text.startsWith(RICH_TEXT_PREFIX)
    ? RICH_TEXT_PREFIX + JSON.stringify(node)
    : text
}
