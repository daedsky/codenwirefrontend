const storageKey = 'code-and-wire-theme'

export function setupTheme(toggle) {
  const root = document.documentElement
  const systemTheme = matchMedia('(prefers-color-scheme: dark)')
  const themeColor = document.querySelector('meta[name="theme-color"]')

  function updateToggle() {
    const dark = (root.dataset.theme || (systemTheme.matches ? 'dark' : 'light')) === 'dark'
    toggle.setAttribute('aria-pressed', String(dark))
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode'
    themeColor.content = getComputedStyle(root).backgroundColor
  }

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme
    else delete root.dataset.theme
    updateToggle()
  }

  toggle.addEventListener('click', () => {
    const theme = toggle.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark'
    applyTheme(theme)
    try {
      localStorage.setItem(storageKey, theme)
    } catch {
      // Keep the selected theme for this page when storage is unavailable.
    }
  })
  systemTheme.addEventListener('change', updateToggle)

  window.addEventListener('storage', (event) => {
    if (event.key === storageKey) applyTheme(event.newValue)
    if (event.key === null) applyTheme(null)
  })
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    try {
      applyTheme(localStorage.getItem(storageKey))
    } catch {
      updateToggle()
    }
  })

  updateToggle()
}
