import 'prosemirror-view/style/prosemirror.css'
import { baseKeymap, setBlockType, toggleMark } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list'
import { EditorState } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { webUrl } from './api.js'
import { instructionsSchema, openInstructions, saveInstructions, textColors, textSizes } from './instructions.js'
import { html, icon } from './ui.js'

const { marks, nodes } = instructionsSchema
const inlineMarks = {
  strong: { label: 'Bold', content: '<b>B</b>', shortcut: 'Control+B Meta+B' },
  em: { label: 'Italic', content: '<i>I</i>', shortcut: 'Control+I Meta+I' },
  underline: { label: 'Underline', content: '<u>U</u>', shortcut: 'Control+U Meta+U' },
  code: { label: 'Inline code', content: icon('code') },
}

export function createRichTextEditor(mount, {
  body = '', onChange, label = 'Instructions', placeholder = 'Write the step instructions…', required = true, describedBy,
}) {
  mount.innerHTML = `
    <span class="instruction-label">${html(label)}</span>
    <div class="instruction-composer">
      <div class="instruction-tools" role="group" aria-label="${html(label)} formatting">
        <div class="instruction-tool-group">
          ${Object.entries(inlineMarks).map(([mark, { label, content, shortcut }]) =>
            tool(mark, label, content, { toggle: true, shortcut })).join('')}
        </div>
        <div class="instruction-tool-group">
          ${menu('block', 'Paragraph style', 'Paragraph', { heading: 'Subheading' })}
          ${menu('size', 'Text size', 'Text size', textSizes)}
          ${menu('color', 'Text color', 'Text color', textColors)}
        </div>
        <div class="instruction-tool-group">
          ${tool('bullet_list', 'Bulleted list', icon('list'), { toggle: true })}
          ${tool('ordered_list', 'Numbered list', icon('ordered-list'), { toggle: true })}
          ${tool('link', 'Insert or edit link', icon('link'))}
        </div>
        <div class="instruction-tool-group">
          ${tool('undo', 'Undo', icon('undo'))}
          ${tool('redo', 'Redo', icon('redo'))}
        </div>
      </div>
      <div class="instruction-link" hidden>
        <label class="field">Link URL<input type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…"></label>
        <button class="button primary" type="button" data-link-apply>Apply</button>
        <button class="button secondary" type="button" data-link-remove>Remove</button>
        <button class="icon-button" type="button" data-link-close aria-label="Close link editor">${icon('x')}</button>
        <p class="form-message" role="alert"></p>
      </div>
      <div data-instruction-input></div>
    </div>`

  const toolbar = mount.querySelector('.instruction-tools')
  const buttons = Object.fromEntries(Array.from(toolbar.querySelectorAll('button'), (button) => [button.dataset.tool, button]))
  const menus = Object.fromEntries(Array.from(toolbar.querySelectorAll('select'), (select) => [select.dataset.menu, select]))
  const linkPanel = mount.querySelector('.instruction-link')
  const linkInput = linkPanel.querySelector('input')
  const linkError = linkPanel.querySelector('.form-message')
  const removeLink = linkPanel.querySelector('[data-link-remove]')
  const originalDoc = openInstructions(body)
  const commands = {
    ...Object.fromEntries(Object.keys(inlineMarks).map((name) => [name, toggleMark(marks[name])])),
    bullet_list: toggleList(nodes.bullet_list),
    ordered_list: toggleList(nodes.ordered_list),
    undo,
    redo,
  }

  const editor = new EditorView(mount.querySelector('[data-instruction-input]'), {
    state: EditorState.create({
      doc: originalDoc,
      plugins: [
        history(),
        keymap({
          'Mod-b': commands.strong,
          'Mod-i': commands.em,
          'Mod-u': commands.underline,
          'Mod-k': () => { openLink(); return true },
          'Mod-z': undo,
          'Mod-y': redo,
          'Mod-Shift-z': redo,
          'Shift-Enter': (state, dispatch) => {
            dispatch(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView())
            return true
          },
          Enter: splitListItem(nodes.list_item),
          Tab: sinkListItem(nodes.list_item),
          'Shift-Tab': liftListItem(nodes.list_item),
        }),
        keymap(baseKeymap),
      ],
    }),
    attributes: {
      class: 'instruction-input instruction-text',
      role: 'textbox',
      'aria-label': label,
      'aria-multiline': 'true',
      'aria-required': String(required),
      ...(describedBy ? { 'aria-describedby': describedBy } : {}),
      'data-placeholder': placeholder,
    },
    dispatchTransaction(transaction) {
      editor.updateState(editor.state.apply(transaction))
      refreshToolbar()
      if (transaction.docChanged) onChange()
    },
  })

  function refreshToolbar() {
    const { state } = editor
    const { selection } = state
    const activeMarks = selection.empty ? state.storedMarks || selection.$from.marks() : selection.$from.nodeAfter?.marks || []
    for (const name of Object.keys(inlineMarks)) {
      buttons[name].setAttribute('aria-pressed', String(Boolean(marks[name].isInSet(activeMarks))))
    }
    const list = enclosingList(selection)
    buttons.bullet_list.setAttribute('aria-pressed', String(list?.type === nodes.bullet_list))
    buttons.ordered_list.setAttribute('aria-pressed', String(list?.type === nodes.ordered_list))
    buttons.undo.disabled = !undo(state)
    buttons.redo.disabled = !redo(state)
    menus.block.value = selection.$from.parent.type === nodes.heading ? 'heading' : ''
    menus.size.value = marks.textSize.isInSet(activeMarks)?.attrs.value || ''
    menus.color.value = marks.textColor.isInSet(activeMarks)?.attrs.value || ''
    editor.dom.dataset.empty = String(state.doc.childCount === 1 && state.doc.firstChild.content.size === 0)
  }

  toolbar.addEventListener('mousedown', (event) => {
    if (event.target.closest('button')) event.preventDefault()
  })
  toolbar.addEventListener('click', (event) => {
    const name = event.target.closest('button')?.dataset.tool
    if (!name) return
    if (name === 'link') {
      openLink()
      return
    }
    commands[name](editor.state, editor.dispatch)
    editor.focus()
  })
  toolbar.addEventListener('change', (event) => {
    const { value, dataset: { menu: name } } = event.target
    if (name === 'block') setBlockType(value ? nodes.heading : nodes.paragraph)(editor.state, editor.dispatch)
    if (name === 'size') setStyle(marks.textSize, value)
    if (name === 'color') setStyle(marks.textColor, value)
    refreshToolbar()
    editor.focus()
  })

  function setStyle(mark, value) {
    const { tr, selection: { from, to, empty } } = editor.state
    if (empty) {
      tr.removeStoredMark(mark)
      if (value) tr.addStoredMark(mark.create({ value }))
    } else {
      tr.removeMark(from, to, mark)
      if (value) tr.addMark(from, to, mark.create({ value }))
    }
    editor.dispatch(tr)
  }

  let linkSelection
  function openLink() {
    linkSelection = linkRange(editor.state.selection)
    linkInput.value = linkSelection.href || ''
    removeLink.hidden = !linkSelection.href
    linkError.textContent = ''
    linkPanel.hidden = false
    linkInput.focus()
    linkInput.select()
  }

  function closeLink() {
    linkPanel.hidden = true
    editor.focus()
  }

  function applyLink() {
    const href = webUrl(linkInput.value)
    if (!href) {
      linkError.textContent = 'Enter a link that begins with http:// or https://.'
      linkInput.focus()
      return
    }
    const { from, to } = linkSelection
    const mark = marks.link.create({ href })
    const { tr } = editor.state
    if (from === to) tr.insert(from, instructionsSchema.text(href, [mark]))
    else tr.removeMark(from, to, marks.link).addMark(from, to, mark)
    editor.dispatch(tr.scrollIntoView())
    closeLink()
  }

  linkPanel.querySelector('[data-link-apply]').addEventListener('click', applyLink)
  linkPanel.querySelector('[data-link-close]').addEventListener('click', closeLink)
  removeLink.addEventListener('click', () => {
    editor.dispatch(editor.state.tr.removeMark(linkSelection.from, linkSelection.to, marks.link))
    closeLink()
  })
  linkPanel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeLink()
    if (event.key === 'Enter' && event.target === linkInput) {
      event.preventDefault()
      applyLink()
    }
  })
  editor.dom.addEventListener('focusin', () => { linkPanel.hidden = true })
  refreshToolbar()

  return {
    focus: () => editor.focus(),
    isEmpty: () => !editor.state.doc.textContent.trim(),
    getBody: (serialize = saveInstructions) => editor.state.doc.eq(originalDoc) ? body : serialize(editor.state.doc),
    setEditable: (editable) => editor.setProps({ editable: () => editable }),
    destroy: () => editor.destroy(),
  }
}

function tool(name, label, content, { toggle, shortcut } = {}) {
  return `<button class="instruction-tool" type="button" data-tool="${name}" aria-label="${label}" title="${label}"${toggle ? ' aria-pressed="false"' : ''}${shortcut ? ` aria-keyshortcuts="${shortcut}"` : ''}>${content}</button>`
}

function menu(name, label, initial, options) {
  return `<select class="instruction-menu" data-menu="${name}" aria-label="${label}" title="${label}">
    <option value="">${initial}</option>
    ${Object.entries(options).map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}
  </select>`
}

function enclosingList({ $from, $to }) {
  for (let depth = $from.depth; depth > 0; depth--) {
    const { type } = $from.node(depth)
    if ((type === nodes.bullet_list || type === nodes.ordered_list) && $to.pos <= $from.end(depth)) {
      return { type, pos: $from.before(depth) }
    }
  }
  return null
}

function toggleList(type) {
  return (state, dispatch) => {
    const list = enclosingList(state.selection)
    if (!list) return wrapInList(type)(state, dispatch)
    if (list.type === type) return liftListItem(nodes.list_item)(state, dispatch)
    dispatch(state.tr.setNodeMarkup(list.pos, type).scrollIntoView())
    return true
  }
}

function linkRange({ $from, from, to, empty }) {
  const { parent } = $from
  const index = $from.index()
  let start = index
  let link = marks.link.isInSet($from.nodeAfter?.marks || [])
  if (!empty) return { from, to, href: link?.attrs.href }
  if (!link && !$from.textOffset && index > 0) {
    start--
    link = marks.link.isInSet(parent.child(start).marks)
  }
  if (!link) return { from, to }
  let end = start + 1
  while (start > 0 && link.isInSet(parent.child(start - 1).marks)) start--
  while (end < parent.childCount && link.isInSet(parent.child(end).marks)) end++
  return { from: $from.posAtIndex(start), to: $from.posAtIndex(end), href: link.attrs.href }
}
