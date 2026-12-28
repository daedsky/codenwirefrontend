import { createRichTextEditor } from './instruction-editor.js'
import { saveDescription } from './instructions.js'
import { adminGuideList, html, icon } from './ui.js'

const categoryDescriptionLimit = 500

export function renderLibraryEditor(panel, {
  key, section, item, adminRequest, tieSlugToTitle, returnToList, onSaved, onOpenGuide,
}) {
  const category = key === 'categories'
  const { label, singular } = section
  const guides = item?.guides ?? []
  panel.innerHTML = `<div class="editor-view">
    <button class="back-link" type="button" id="library-back">${icon('back')} All ${label.toLowerCase()}</button>
    <div class="workspace-heading"><h2 tabindex="-1">${item ? 'Edit' : 'New'} ${singular}</h2></div>
    <div${item ? ' class="library-editor-layout"' : ''}>
      <form id="library-form">
        <fieldset class="editor-card library-fields">
          <div class="${category ? 'field-grid' : 'field'}">
            <label class="field">Name<input name="name" required pattern=".*\\S.*" maxlength="${category ? 120 : 200}" value="${html(item?.name)}"></label>
            ${category ? `<label class="field">Slug<input name="slug" required maxlength="140" ${item ? '' : 'pattern="[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*"'} spellcheck="false" value="${html(item?.slug)}"></label>` : ''}
          </div>
          <div data-description></div>
          ${category ? '<p class="description-count muted" id="description-count"></p>' : ''}
          <button class="button primary" type="submit">Save ${singular} ${icon('arrow')}</button>
          <p class="form-message" role="alert"></p>
          <p class="save-notice" role="status" hidden></p>
        </fieldset>
      </form>
      ${item ? `
        <section class="editor-card library-usage" aria-labelledby="library-usage-title">
          <h3 id="library-usage-title">${category ? 'Guides in this category' : 'Guides using this component'}</h3>
          ${guides.length ? adminGuideList(guides) : `<p class="muted">${category ? 'No guides are in this category yet.' : 'No guides use this component yet.'}</p>`}
        </section>` : ''}
    </div>
  </div>`

  const form = panel.querySelector('form')
  const fields = form.querySelector('fieldset')
  const count = form.querySelector('#description-count')
  const feedback = form.querySelector('.form-message')
  const notice = form.querySelector('.save-notice')
  const { name, slug } = form.elements
  let dirty = false
  let saving = false

  const description = createRichTextEditor(form.querySelector('[data-description]'), {
    body: item?.description ?? '',
    label: 'Description',
    placeholder: 'Write a description…',
    required: false,
    describedBy: count?.id,
    onChange() {
      markDirty()
      updateCount()
      form.dispatchEvent(new Event('editorchange'))
    },
  })

  function getDescription() {
    return description.isEmpty() ? '' : description.getBody(saveDescription)
  }

  function updateCount() {
    if (!count) return
    const length = Array.from(getDescription()).length
    count.textContent = `${length} / ${categoryDescriptionLimit} characters including formatting`
    count.classList.toggle('over-limit', length > categoryDescriptionLimit)
  }

  function markDirty() {
    dirty = true
    feedback.textContent = ''
    notice.hidden = true
  }

  if (category) tieSlugToTitle(name, slug)
  name.addEventListener('input', markDirty)
  slug?.addEventListener('input', markDirty)
  panel.querySelector('#library-back').addEventListener('click', returnToList)
  panel.querySelectorAll('[data-guide]').forEach((button) => {
    button.addEventListener('click', () => onOpenGuide(Number(button.dataset.guide)))
  })
  updateCount()
  if (item) panel.querySelector('h2').focus()
  else name.focus()

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (saving) return
    const text = getDescription()
    if (category && Array.from(text).length > categoryDescriptionLimit) {
      feedback.textContent = `Category descriptions can use up to ${categoryDescriptionLimit} characters including formatting.`
      description.focus()
      return
    }

    const payload = { name: name.value.trim(), description: text || null }
    if (category) payload.slug = slug.value.trim()
    saving = true
    fields.disabled = true
    description.setEditable(false)
    feedback.textContent = ''
    notice.hidden = true
    try {
      const path = item ? `/${key}/${item.id}` : `/${key}`
      const saved = await adminRequest(path, { method: item ? 'PUT' : 'POST', body: payload })
      dirty = false
      if (item) {
        notice.textContent = `${saved.name} updated.`
        notice.hidden = false
      } else {
        onSaved(saved)
      }
    } catch (error) {
      feedback.textContent = error.message
    } finally {
      saving = false
      if (form.isConnected) {
        fields.disabled = false
        description.setEditable(true)
      }
    }
  })

  return { form, isDirty: () => dirty, destroy: description.destroy }
}
