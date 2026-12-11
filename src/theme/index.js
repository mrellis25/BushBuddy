import theme from './theme.config'

export function applyTheme(overrides = {}) {
  const colors = { ...theme.colors, ...(overrides.accent && { accent: overrides.accent }) }
  for (const [k, v] of Object.entries(colors)) {
    document.documentElement.style.setProperty(`--${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, v)
  }
}
export default theme
