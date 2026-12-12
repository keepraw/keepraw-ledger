// Read only the appearance preference before the stylesheet and application load.
try {
  const theme = localStorage.getItem('keepraw-ledger-theme')
  if (theme === 'light' || theme === 'dark' || theme === 'system') {
    document.documentElement.dataset.theme = theme === 'system'
      ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme
  }
} catch {
  // The application can still resolve the preference when localStorage is blocked.
}
