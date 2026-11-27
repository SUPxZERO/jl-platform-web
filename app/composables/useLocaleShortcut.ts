export function useLocaleSwitcher() {
  const { locale, setLocale } = useI18n()

  async function toggleLocale(): Promise<void> {
    const next = locale.value === 'km' ? 'en' : 'km'
    await setLocale(next)
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('jl_locale', next)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next
    }
  }

  return {
    locale,
    toggleLocale,
  }
}
