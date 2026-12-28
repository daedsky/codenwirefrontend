import { request } from './api.js'
import { frame, html, icon, loading } from './ui.js'

const passwordMinimum = 15
const passwordMaximum = 128

function accountRequest(action, { method = 'GET', body } = {}) {
  const headers = method === 'POST' ? { 'X-Code-Wire-Account': '1' } : undefined
  return request(`/api/auth/${action}`, { method, body, headers, credentials: 'include' })
}

export async function loadAccount() {
  try {
    return await accountRequest('me')
  } catch (error) {
    if (error.status === 401) return null
    throw error
  }
}

export function setupAccountNavigation(link, session) {
  async function setAccountLink(accountRequest) {
    const account = await accountRequest.catch(() => null)
    link.href = account ? '/account' : '/login'
    link.textContent = account ? 'Account' : 'Sign in'
  }

  setAccountLink(session)
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    const page = location.pathname.replace(/\/+$/, '')
    if (['/account', '/login', '/signup'].includes(page)) location.reload()
    else setAccountLink(loadAccount())
  })
}

export function renderAccountPage(app, mode, session) {
  if (mode === 'account') {
    document.title = 'Your account · Code & Wire'
    app.innerHTML = frame('account', `<div class="shell login-page" id="reader-account">${loading('Loading your account…')}</div>`)
    showAccount(app.querySelector('#reader-account'), session)
    return
  }

  const registering = mode === 'signup'
  const title = registering ? 'Create an account' : 'Sign in'
  document.title = `${title} · Code & Wire`
  app.innerHTML = frame(mode, `<div class="shell login-page">
    <form class="login-card account-card" id="reader-auth" method="post">
      <span class="section-icon">${icon('person')}</span>
      <h1>${title}</h1>
      <label class="field">Email
        <input name="email" type="email" autocomplete="${registering ? 'email' : 'username'}" maxlength="254" required>
      </label>
      <label class="field">Password
        <input name="password" type="password" autocomplete="${registering ? 'new-password' : 'current-password'}"
          ${registering ? 'aria-describedby="password-hint"' : ''} required>
      </label>
      ${registering ? `<p class="password-hint muted" id="password-hint">Use ${passwordMinimum} to ${passwordMaximum} characters.</p>`
        : ''}
      <label class="password-visibility"><input type="checkbox"> Show password</label>
      <button class="button primary" type="submit">${registering ? 'Create account' : 'Sign in'} ${icon('arrow')}</button>
      <p class="form-message" role="alert"></p>
      <p class="account-switch">${registering
        ? 'Already have an account? <a href="/login">Sign in</a>'
        : 'New to Code &amp; Wire? <a href="/signup">Create an account</a>'}</p>
    </form>
  </div>`)

  const form = app.querySelector('#reader-auth')
  const { email, password } = form.elements
  const submit = form.querySelector('[type="submit"]')
  const feedback = form.querySelector('.form-message')
  form.querySelector('[type="checkbox"]').addEventListener('change', (event) => {
    password.type = event.target.checked ? 'text' : 'password'
  })
  form.addEventListener('input', () => { feedback.textContent = '' })
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (submit.disabled) return
    const length = Array.from(password.value).length
    if ((registering && length < passwordMinimum) || length > passwordMaximum) {
      feedback.textContent = registering
        ? `Use ${passwordMinimum} to ${passwordMaximum} characters for your password.`
        : `Passwords can contain up to ${passwordMaximum} characters.`
      password.focus()
      return
    }

    submit.disabled = true
    feedback.textContent = ''
    try {
      await accountRequest(mode, {
        method: 'POST', body: { email: email.value.trim(), password: password.value },
      })
      password.value = ''
      location.replace('/account')
    } catch (error) {
      feedback.textContent = error.message
      submit.disabled = false
    }
  })
  session.then((account) => {
    if (account) location.replace('/account')
  }).catch(() => {})
}

async function showAccount(container, session) {
  let account
  try {
    account = await session
  } catch (error) {
    container.innerHTML = `<section class="login-card account-card">
      <h1>Your account</h1>
      <p class="form-message" role="alert">${html(error.message)}</p>
      <button class="button secondary" type="button">Try again</button>
    </section>`
    container.querySelector('button').addEventListener('click', () => {
      container.innerHTML = loading('Loading your account…')
      showAccount(container, loadAccount())
    })
    return
  }

  if (!account) {
    container.innerHTML = `<section class="login-card account-card">
      <span class="section-icon">${icon('person')}</span>
      <h1>Your account</h1>
      <a class="button primary" href="/login">Sign in ${icon('arrow')}</a>
      <p class="account-switch">New to Code &amp; Wire? <a href="/signup">Create an account</a></p>
    </section>`
    return
  }

  container.innerHTML = `<section class="login-card account-card">
    <span class="section-icon">${icon('person')}</span>
    <h1>Your account</h1>
    <dl class="account-email"><dt>Email</dt><dd>${html(account.email)}</dd></dl>
    <div class="account-actions">
      <a class="button primary" href="/#guides">Explore guides ${icon('arrow')}</a>
      <button class="button secondary" type="button">Sign out</button>
    </div>
    <p class="form-message" role="alert"></p>
  </section>`
  const signOut = container.querySelector('button')
  const feedback = container.querySelector('.form-message')
  signOut.addEventListener('click', async () => {
    signOut.disabled = true
    feedback.textContent = ''
    try {
      await accountRequest('logout', { method: 'POST' })
      location.replace('/login')
    } catch (error) {
      feedback.textContent = error.message
      signOut.disabled = false
    }
  })
}
