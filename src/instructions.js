import { DOMParser, DOMSerializer, Schema } from 'prosemirror-model'
import { bulletList, listItem, orderedList } from 'prosemirror-schema-list'
import { webUrl } from './api.js'
import { html } from './ui.js'

const bodyPrefix = 'codenwire:instructions:v1\n'
const descriptionPrefix = 'codenwire:description:v1\n'

export const textSizes = {
  small: 'Small',
  large: 'Large',
  'extra-large': 'Extra large',
}

export const textColors = {
  red: 'Red',
  amber: 'Amber',
  green: 'Green',
  blue: 'Blue',
  violet: 'Violet',
}

function textStyle(attribute, values) {
  return {
    attrs: {
      value: {
        validate(value) {
          if (typeof value !== 'string' || !Object.hasOwn(values, value)) {
            throw new RangeError('Unsupported instruction formatting')
          }
        },
      },
    },
    parseDOM: [{
      tag: `span[${attribute}]`,
      getAttrs(node) {
        const value = node.getAttribute(attribute)
        return Object.hasOwn(values, value) ? { value } : false
      },
    }],
    toDOM: ({ attrs }) => ['span', { [attribute]: attrs.value }, 0],
  }
}

export const instructionsSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'inline*', group: 'block', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      content: 'inline*', group: 'block', defining: true,
      parseDOM: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag) => ({ tag })),
      toDOM: () => ['h4', 0],
    },
    ordered_list: { ...orderedList, content: 'list_item+', group: 'block' },
    bullet_list: { ...bulletList, content: 'list_item+', group: 'block' },
    list_item: { ...listItem, content: 'paragraph block*' },
    text: { group: 'inline' },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
  },
  marks: {
    link: {
      attrs: {
        href: {
          validate(value) {
            if (typeof value !== 'string' || !webUrl(value)) throw new RangeError('Invalid instruction link')
          },
        },
      },
      inclusive: false,
      parseDOM: [{
        tag: 'a[href]',
        getAttrs(node) {
          const href = webUrl(node.getAttribute('href'))
          return href ? { href } : false
        },
      }],
      toDOM: ({ attrs }) => ['a', { href: attrs.href, target: '_blank', rel: 'noopener noreferrer' }, 0],
    },
    strong: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight', getAttrs: (value) => /^(bold|bolder|[5-9]00)$/.test(value) && null }],
      toDOM: () => ['strong', 0],
    },
    em: {
      parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
      toDOM: () => ['em', 0],
    },
    underline: {
      parseDOM: [{ tag: 'u' }, { style: 'text-decoration', getAttrs: (value) => value.includes('underline') ? null : false }],
      toDOM: () => ['u', 0],
    },
    code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
    textSize: textStyle('data-text-size', textSizes),
    textColor: textStyle('data-text-color', textColors),
  },
})

function richDocument(body, dom = globalThis.document) {
  try {
    let doc
    if (body.startsWith(bodyPrefix)) {
      doc = instructionsSchema.nodeFromJSON(JSON.parse(body.slice(bodyPrefix.length)))
    } else if (body.startsWith(descriptionPrefix)) {
      const template = dom.createElement('template')
      template.innerHTML = body.slice(descriptionPrefix.length)
      doc = DOMParser.fromSchema(instructionsSchema).parse(template.content, { preserveWhitespace: 'full' })
    } else {
      return null
    }
    if (doc.type !== instructionsSchema.topNodeType) return null
    doc.check()
    return doc
  } catch {
    return null
  }
}

export function openInstructions(body = '') {
  return richDocument(body) || instructionsSchema.node('doc', null,
    body.split(/\r\n?|\n/).map((line) => instructionsSchema.node('paragraph', null,
      line ? instructionsSchema.text(line) : null)))
}

export function saveInstructions(doc) {
  return bodyPrefix + JSON.stringify(doc.toJSON())
}

export function saveDescription(doc) {
  const lines = []
  let plain = true
  doc.forEach((block) => {
    if (block.type !== instructionsSchema.nodes.paragraph) plain = false
    block.forEach((node) => {
      if (!node.isText || node.marks.length) plain = false
    })
    lines.push(block.textContent)
  })
  const text = lines.join('\n').trim()
  if (plain && !text.startsWith(bodyPrefix) && !text.startsWith(descriptionPrefix)) return text
  return descriptionPrefix + serializeHtml(doc)
}

export function richTextHtml(body, dom = globalThis.document) {
  const doc = richDocument(body, dom)
  return doc ? serializeHtml(doc, dom) : html(body)
}

function serializeHtml(doc, dom = globalThis.document) {
  const container = dom.createElement('div')
  const serializer = DOMSerializer.fromSchema(instructionsSchema)
  container.append(serializer.serializeFragment(doc.content, { document: dom }))
  return container.innerHTML
}
