import { imageUrl, webUrl } from './api.js'
import { createRichTextEditor } from './instruction-editor.js'
import { guideContent } from './public-content.js'
import { guideHref, html, icon } from './ui.js'

export function renderEditor(panel, { id, guide, categories, components, adminRequest, tieSlugToTitle, returnToList, backLabel = 'All guides' }) {
  const draft = guide ?? { difficulty: 'beginner', steps: [], components: [] }
  let dirty = false
  let uploads = 0
  let saving = false
  const stepEditors = new Map()

  panel.innerHTML = `
    <div class="editor-view">
      <button class="back-link" type="button" id="editor-back">${icon('back')} ${html(backLabel)}</button>
      <div class="workspace-heading editor-heading">
        <h2>${id ? 'Edit guide' : 'New guide'}</h2>
        <button id="preview-guide" class="button secondary" type="button"${id ? '' : ' hidden'}>Preview saved guide ${icon('external')}</button>
      </div>
      <p class="form-message" id="preview-error" role="alert"></p>
      <form id="guide-form">
        <fieldset class="editor-fields">
          <section class="editor-card" aria-labelledby="details-title">
            <h3 id="details-title">Guide details</h3>
            <div class="field-grid">
              <label class="field">Title<input name="title" required maxlength="200" pattern=".*\\S.*" value="${html(draft.title)}"></label>
              <label class="field">Slug<input name="slug" required maxlength="220" ${id ? '' : 'pattern="[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*"'} spellcheck="false" value="${html(draft.slug)}"></label>
              <label class="field">Category<select name="category_id"><option value="">No category</option>${options(categories, draft.category_id)}</select></label>
              <label class="field">Difficulty<input name="difficulty" list="difficulty-levels" required maxlength="40" pattern=".*\\S.*" value="${html(draft.difficulty)}"></label>
            </div>
            <datalist id="difficulty-levels"><option value="beginner"><option value="intermediate"><option value="advanced"></datalist>
            <label class="field">Summary<textarea name="summary" required maxlength="500" rows="3">
${html(draft.summary)}</textarea></label>
            ${imagePicker('Cover image', 'cover_image_url', draft.cover_image_url)}
            <label class="field">YouTube URL<input name="youtube_url" type="url" maxlength="2048" value="${html(draft.youtube_url)}" placeholder="https://www.youtube.com/watch?v=…"></label>
          </section>
          <section class="editor-card" aria-labelledby="editor-parts">
            <div class="editor-card-heading">
              <h3 id="editor-parts">Required components</h3>
              <button class="button secondary" type="button" data-add="component"${components.length ? '' : ' disabled'}>${icon('plus')} Add component</button>
            </div>
            ${components.length ? '' : '<p class="muted">Add parts in the Components section before attaching them to guides.</p>'}
            <div id="component-rows"></div>
          </section>
          <section class="editor-card" aria-labelledby="editor-steps">
            <div class="editor-card-heading">
              <h3 id="editor-steps">Build steps</h3>
              <button class="button secondary" type="button" data-add="step">${icon('plus')} Add step</button>
            </div>
            <div id="step-rows"></div>
          </section>
          <div class="editor-actions">
            <label class="publish-check"><input type="checkbox" name="is_published"${draft.is_published ? ' checked' : ''}> Publish this guide</label>
            <button type="submit" class="button primary" id="save-guide">Save guide ${icon('arrow')}</button>
            <div class="form-feedback">
              <p class="form-message" role="alert"></p>
              <p class="save-notice" role="status" hidden></p>
              <a class="text-link" id="public-guide" target="_blank" rel="noopener noreferrer" href="${html(guideHref(draft.slug || ''))}"${draft.is_published ? '' : ' hidden'}>Open public guide ${icon('external')}</a>
            </div>
          </div>
        </fieldset>
      </form>
    </div>
    <div id="guide-preview" hidden></div>`

  const form = panel.querySelector('#guide-form')
  const fields = form.querySelector('fieldset')
  const guideFields = {
    title: form.elements.title, slug: form.elements.slug,
    category: form.elements.category_id, difficulty: form.elements.difficulty,
    summary: form.elements.summary, cover: form.elements.cover_image_url,
    video: form.elements.youtube_url, published: form.elements.is_published,
  }
  const rows = {
    step: form.querySelector('#step-rows'),
    component: form.querySelector('#component-rows'),
  }
  const submit = form.querySelector('#save-guide')
  const feedback = form.querySelector('.form-message')
  const notice = form.querySelector('.save-notice')
  const previewButton = panel.querySelector('#preview-guide')
  const previewError = panel.querySelector('#preview-error')
  const published = form.querySelector('#public-guide')
  const editorView = panel.querySelector('.editor-view')
  const preview = panel.querySelector('#guide-preview')
  const heading = panel.querySelector('.editor-heading h2')

  for (const step of draft.steps) addRow('step', step)
  for (const component of draft.components) addRow('component', component)
  tieSlugToTitle(guideFields.title, guideFields.slug)
  panel.querySelector('#editor-back').addEventListener('click', returnToList)
  form.addEventListener('input', markDirty)
  form.addEventListener('change', markDirty)

  function markDirty() {
    dirty = true
    feedback.textContent = ''
    notice.hidden = true
  }

  function signalEdit() {
    markDirty()
    form.dispatchEvent(new Event('editorchange'))
  }

  function addRow(kind, value = {}, focus = false) {
    const container = rows[kind]
    container.insertAdjacentHTML('beforeend', `<article class="editor-row" data-kind="${kind}">
      <div class="row-heading">
        <h4></h4>
        <div class="row-tools">
          <button class="icon-button" type="button" data-move="up" aria-label="Move ${kind} up">${icon('up')}</button>
          <button class="icon-button" type="button" data-move="down" aria-label="Move ${kind} down">${icon('down')}</button>
          <button class="icon-button remove" type="button" data-remove aria-label="Remove ${kind}">${icon('x')}</button>
        </div>
      </div>
      ${kind === 'step' ? stepFields(value) : componentFields(value, components)}
    </article>`)
    const row = container.lastElementChild
    if (kind === 'step') {
      const editor = createRichTextEditor(row.querySelector('[data-instructions]'), { body: value.body, onChange: signalEdit })
      stepEditors.set(row, editor)
    }
    renumber(kind)
    if (focus) row.querySelector('input, select').focus()
  }

  function renumber(kind) {
    Array.from(rows[kind].children).forEach((row, index, group) => {
      row.querySelector('h4').textContent = `${kind === 'step' ? 'Step' : 'Component'} ${index + 1}`
      row.querySelector('[data-move="up"]').disabled = index === 0
      row.querySelector('[data-move="down"]').disabled = index === group.length - 1
    })
  }

  form.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.add) {
      addRow(button.dataset.add, {}, true)
      signalEdit()
    }
    const row = button.closest('[data-kind]')
    if (!row) return
    const { kind } = row.dataset
    if (button.hasAttribute('data-remove')) {
      const nextFocus = (row.nextElementSibling || row.previousElementSibling)?.querySelector('[data-remove]')
      stepEditors.get(row)?.destroy()
      stepEditors.delete(row)
      row.remove()
      renumber(kind)
      const focusTarget = nextFocus || form.querySelector(`[data-add="${kind}"]`)
      focusTarget.focus()
      signalEdit()
    }
    if (button.dataset.move) {
      const adjacent = button.dataset.move === 'up' ? row.previousElementSibling : row.nextElementSibling
      if (!adjacent) return
      if (button.dataset.move === 'up') adjacent.before(row)
      else adjacent.after(row)
      renumber(kind)
      if (button.disabled) row.querySelector('button:not(:disabled)')?.focus()
      else button.focus()
      signalEdit()
    }
  })

  form.addEventListener('input', (event) => {
    if (event.target.matches('[data-image-url]')) updateImagePreview(event.target)
  })
  form.addEventListener('change', async (event) => {
    if (!event.target.matches('[data-image-file]')) return
    const picker = event.target.closest('.image-picker')
    const feedback = picker.querySelector('.upload-feedback')
    const url = picker.querySelector('[data-image-url]')
    const input = event.target
    const file = input.files[0]
    if (!file) return
    input.value = ''
    if (file.size > 8 * 1024 * 1024) {
      feedback.textContent = 'Choose an image that is 8 MB or smaller.'
      return
    }
    input.disabled = true
    url.disabled = true
    submit.disabled = true
    uploads++
    feedback.textContent = 'Uploading…'
    const body = new FormData()
    body.set('image', file)
    try {
      const result = await adminRequest('/images', { method: 'POST', body })
      if (!picker.isConnected) return
      url.value = result.image_url
      feedback.textContent = 'Image uploaded.'
      updateImagePreview(url)
      signalEdit()
    } catch (error) {
      feedback.textContent = error.message
    } finally {
      input.disabled = false
      url.disabled = false
      uploads--
      submit.disabled = saving || uploads > 0
    }
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (uploads || saving) return
    feedback.textContent = ''
    notice.hidden = true
    const stepRows = Array.from(rows.step.children)
    const missingStep = stepRows.findIndex((row) => stepEditors.get(row).isEmpty())
    if (missingStep !== -1) {
      feedback.textContent = `Enter instructions for step ${missingStep + 1}.`
      stepEditors.get(stepRows[missingStep]).focus()
      return
    }
    const value = (field) => field.value.trim()
    const optional = (field) => value(field) || null
    const payload = {
      title: value(guideFields.title), slug: value(guideFields.slug),
      category_id: Number(guideFields.category.value) || null, difficulty: value(guideFields.difficulty),
      summary: value(guideFields.summary), cover_image_url: optional(guideFields.cover),
      youtube_url: optional(guideFields.video), is_published: guideFields.published.checked,
      steps: stepRows.map((row, index) => ({
        title: value(row.querySelector('[name="step_title"]')),
        body: stepEditors.get(row).getBody(),
        image_url: optional(row.querySelector('[data-image-url]')),
        sort_order: index,
      })),
      components: Array.from(rows.component.children, (row, index) => ({
        component_id: Number(row.querySelector('[name="component_id"]').value),
        quantity: value(row.querySelector('[name="quantity"]')),
        notes: optional(row.querySelector('[name="notes"]')),
        purchase_url: optional(row.querySelector('[name="purchase_url"]')),
        sort_order: index,
      })),
    }

    if (!payload.summary || !payload.slug || /[/\\?#]/.test(payload.slug) || ['.', '..'].includes(payload.slug)) {
      feedback.textContent = 'Enter a summary and a slug that can be used in a guide URL.'
      const invalidField = payload.summary ? guideFields.slug : guideFields.summary
      invalidField.focus()
      return
    }
    if (new Set(payload.components.map((part) => part.component_id)).size !== payload.components.length) {
      feedback.textContent = 'Add each component once and use its quantity field for multiples.'
      return
    }
    if (payload.components.some(({ purchase_url }) => purchase_url && !webUrl(purchase_url))) {
      feedback.textContent = 'Enter purchase links that begin with http:// or https://.'
      return
    }

    saving = true
    fields.disabled = true
    for (const editor of stepEditors.values()) editor.setEditable(false)
    previewButton.disabled = true
    submit.textContent = 'Saving…'
    try {
      const saved = await adminRequest(id ? `/guides/${id}` : '/guides', { method: id ? 'PUT' : 'POST', body: payload })
      id = saved.id
      dirty = false
      heading.textContent = 'Edit guide'
      previewButton.hidden = false
      published.href = guideHref(saved.slug)
      published.hidden = !saved.is_published
      notice.textContent = saved.is_published ? 'Guide saved and published.' : 'Draft saved.'
      notice.hidden = false
    } catch (error) {
      feedback.textContent = error.message
    } finally {
      fields.disabled = false
      for (const editor of stepEditors.values()) editor.setEditable(true)
      saving = false
      previewButton.disabled = false
      submit.innerHTML = `Save guide ${icon('arrow')}`
    }
  })

  previewButton.addEventListener('click', async () => {
    previewError.textContent = ''
    previewButton.disabled = true
    try {
      const saved = await adminRequest(`/guides/${id}/preview`)
      if (!form.isConnected) return
      preview.innerHTML = `
        <div class="preview-bar"><button class="back-link" type="button">${icon('back')} Back to editor</button><span class="tag">Saved preview</span></div>
        ${guideContent(saved)}`
      preview.hidden = false
      editorView.hidden = true
      const back = preview.querySelector('button')
      back.focus()
      back.addEventListener('click', () => {
        preview.hidden = true
        preview.replaceChildren()
        editorView.hidden = false
        previewButton.focus()
      })
    } catch (error) {
      previewError.textContent = error.message
    } finally {
      previewButton.disabled = false
    }
  })

  return {
    form,
    isDirty: () => dirty,
    destroy() {
      for (const editor of stepEditors.values()) editor.destroy()
      stepEditors.clear()
    },
  }
}

function options(items, current) {
  const entries = items.map(({ id, name }) =>
    `<option value="${id}"${id === current ? ' selected' : ''}>${html(name)}</option>`).join('')
  if (current && !items.some(({ id }) => id === current)) {
    return entries + `<option value="${current}" selected>Unavailable (ID ${current})</option>`
  }
  return entries
}

function stepFields(step) {
  return `<label class="field">Step title<input name="step_title" required maxlength="200" pattern=".*\\S.*" value="${html(step.title)}"></label>
    <div data-instructions></div>
    ${imagePicker('Step image', 'step_image_url', step.image_url)}`
}

function componentFields(component, components) {
  return `<div class="field-grid">
    <label class="field">Component<select name="component_id" required><option value="">Choose a component</option>${options(components, component.component_id)}</select></label>
    <label class="field">Quantity<input name="quantity" required maxlength="80" pattern=".*\\S.*" value="${html(component.quantity ?? '1')}"></label>
  </div>
  <label class="field">Notes<textarea name="notes" rows="2" maxlength="500">
${html(component.notes)}</textarea></label>
  <label class="field">Purchase URL<input name="purchase_url" type="url" maxlength="2048" value="${html(component.purchase_url)}" placeholder="https://…"></label>`
}

function imagePicker(label, name, value) {
  const url = imageUrl(value)
  return `<div class="image-picker">
    <div class="field-grid upload-grid">
      <label class="field">${label} URL<input name="${name}" data-image-url maxlength="2048" value="${html(value)}" placeholder="/media/… or https://…"></label>
      <label class="upload-label">${icon('upload')} Upload image<input class="sr-only" data-image-file type="file" accept="image/jpeg,image/png,image/webp"></label>
    </div>
    <img class="api-photo upload-preview" alt=""${url ? ` src="${html(url)}"` : ' hidden'}>
    <p class="upload-feedback" role="status"></p>
  </div>`
}

function updateImagePreview(field) {
  const image = field.closest('.image-picker').querySelector('img')
  const url = imageUrl(field.value)
  if (url) image.src = url
  else image.removeAttribute('src')
  image.hidden = !url
}
