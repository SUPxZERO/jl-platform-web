import { defineStore } from 'pinia'
import type { MembershipSummary } from '~/composables/useApiClient'

export type DepartmentFilter = 'all' | 'finance' | 'hr' | 'it' | 'operations'
export type CurrencyDisplayMode = 'USD' | 'KHR' | 'ORIGINAL'
export type ThemeMode = 'light' | 'dark'
export type UserRole = MembershipSummary['role']

export interface CompanyProfile {
  id: string
  name: string
  legalName: string
  accentColor: string
  baseCurrency: string
}

export interface SessionUser {
  id: string
  email: string
  name: string
  role: UserRole
  twoFactorEnabled: boolean
  preferredLocale?: string
}

const DEFAULT_COMPANY: CompanyProfile = {
  id: 'sepakam-jl',
  name: 'សិប្បកម្ម JL',
  legalName: 'SEPAKAM JL FOOD PRODUCT INDUSTRIES CO., LTD.',
  accentColor: '#B3202F',
  baseCurrency: 'USD',
}

export const useAppStore = defineStore('jl-app', {
  state: () => ({
    companies: [DEFAULT_COMPANY] as CompanyProfile[],
    activeCompanyId: DEFAULT_COMPANY.id,
    activeDepartment: 'all' as DepartmentFilter,
    activeCurrency: 'USD' as CurrencyDisplayMode,
    theme: 'light' as ThemeMode,
    sidebarCollapsed: false,
    commandPaletteOpen: false,
    user: {
      id: 'preview-manager',
      email: 'manager@sepakamjl.com',
      name: 'JL Manager',
      role: 'COMPANY_OWNER',
      twoFactorEnabled: true,
    } as SessionUser | null,
  }),
  getters: {
    activeCompany(state): CompanyProfile {
      return (
        state.companies.find((company) => company.id === state.activeCompanyId) ??
        DEFAULT_COMPANY
      )
    },
    canAccessUtilities(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER' ||
        state.user.role === 'FINANCE_OFFICER'
      )
    },
  },
  actions: {
    setCompanyProfile(profile: CompanyProfile): void {
      const existingIndex = this.companies.findIndex((c) => c.id === profile.id)
      if (existingIndex >= 0) {
        this.companies[existingIndex] = profile
      } else {
        this.companies.unshift(profile)
      }
      this.setCompany(profile.id)
    },
    setCompany(companyId: string): void {
      this.activeCompanyId = companyId
      const selected = this.companies.find((c) => c.id === companyId)
      if (selected && typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--jl-accent', selected.accentColor)
      }
    },
    setDepartment(dept: DepartmentFilter): void {
      this.activeDepartment = dept
    },
    setCurrency(mode: CurrencyDisplayMode): void {
      this.activeCurrency = mode
    },
    setTheme(mode: ThemeMode): void {
      this.theme = mode
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', mode === 'dark')
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('jl_theme', mode)
      }
    },
    toggleTheme(): void {
      this.setTheme(this.theme === 'dark' ? 'light' : 'dark')
    },
    initPreferences(): void {
      if (typeof localStorage !== 'undefined') {
        const storedTheme = localStorage.getItem('jl_theme')
        if (storedTheme === 'dark' || storedTheme === 'light') {
          this.setTheme(storedTheme)
        }
      }
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty(
          '--jl-accent',
          this.activeCompany.accentColor,
        )
      }
    },
    toggleSidebar(): void {
      this.sidebarCollapsed = !this.sidebarCollapsed
    },
    setCommandPaletteOpen(open: boolean): void {
      this.commandPaletteOpen = open
    },
    setUser(user: SessionUser | null): void {
      this.user = user
    },
  },
})
