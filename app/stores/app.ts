import { defineStore } from 'pinia'
import {
  useApiClient,
  type Company,
  type Currency,
  type Department,
  type MembershipSummary,
  type UserSummary,
} from '~/composables/useApiClient'

export type DepartmentFilter = string
export type CurrencyDisplayMode = string
export type UserRole = MembershipSummary['role']

export interface CompanyProfile {
  id: string
  name: string
  legalName: string
  accentColor: string
  baseCurrency: string
  logoUrl?: string | null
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

const DEFAULT_CURRENCIES: Currency[] = [
  {
    id: 'default-usd',
    company_id: 'sepakam-jl',
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimal_places: 2,
    is_base: true,
    is_active: true,
    rate_to_base: '1.000000',
    created_at: '',
    updated_at: '',
  },
  {
    id: 'default-khr',
    company_id: 'sepakam-jl',
    code: 'KHR',
    name: 'Cambodian Riel',
    symbol: '៛',
    decimal_places: 0,
    is_base: false,
    is_active: true,
    rate_to_base: '0.000244',
    created_at: '',
    updated_at: '',
  },
]

export const useAppStore = defineStore('jl-app', {
  state: () => ({
    companies: [DEFAULT_COMPANY] as CompanyProfile[],
    activeCompanyId: DEFAULT_COMPANY.id,
    activeDepartment: 'all' as DepartmentFilter,
    activeCurrency: 'USD' as CurrencyDisplayMode,
    currencies: DEFAULT_CURRENCIES as Currency[],
    departments: [] as Department[],
    sidebarCollapsed: false,
    commandPaletteOpen: false,
    sessionHydrated: false,
    user: null as SessionUser | null,
  }),
  getters: {
    activeCompany(state): CompanyProfile {
      return (
        state.companies.find((company) => company.id === state.activeCompanyId) ??
        DEFAULT_COMPANY
      )
    },
    activeCurrencies(state): Currency[] {
      const active = state.currencies.filter((c) => c.is_active)
      return active.length > 0 ? active : DEFAULT_CURRENCIES
    },
    baseCurrencyCode(state): string {
      const base = state.currencies.find((c) => c.is_base)
      return base?.code ?? this.activeCompany.baseCurrency ?? 'USD'
    },
    canAccessUtilities(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER' ||
        state.user.role === 'FINANCE_OFFICER'
      )
    },
    canOverrideBudget(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER'
      )
    },
    canManageSecurity(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER'
      )
    },
    canManageHr(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER' ||
        state.user.role === 'DEPARTMENT_LEAD'
      )
    },
    canApproveHr(state): boolean {
      if (!state.user) return false
      return (
        state.user.role === 'DEVELOPER_ADMIN' ||
        state.user.role === 'COMPANY_OWNER' ||
        state.user.role === 'DEPARTMENT_LEAD'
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
    setCurrencies(list: Currency[]): void {
      if (list.length === 0) return
      this.currencies = list
      const base = list.find((c) => c.is_base)
      if (base) {
        const company = this.companies.find((c) => c.id === this.activeCompanyId)
        if (company) {
          company.baseCurrency = base.code
        }
      }
    },
    setDepartments(list: Department[]): void {
      this.departments = list
    },
    setDepartment(dept: DepartmentFilter): void {
      this.activeDepartment = dept
    },
    setCurrency(mode: CurrencyDisplayMode): void {
      this.activeCurrency = mode
    },
    initPreferences(): void {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('dark')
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
    applyAuthSession(payload: {
      company: Company
      user: UserSummary
      membership: MembershipSummary
    }): void {
      this.setCompanyProfile({
        id: payload.company.id,
        name: payload.company.name,
        legalName: payload.company.legal_name,
        accentColor: payload.company.accent_color,
        baseCurrency: this.baseCurrencyCode,
        logoUrl: payload.company.logo_url,
      })
      this.setUser({
        id: payload.user.id,
        email: payload.user.email,
        name: payload.user.name,
        role: payload.membership.role,
        twoFactorEnabled: payload.user.totp_enabled,
        preferredLocale: payload.user.preferred_locale,
      })
      this.sessionHydrated = true
    },
    async hydrateSession(force = false): Promise<void> {
      if (this.sessionHydrated && !force) return
      try {
        const api = useApiClient()
        const { data } = await api.GET('/api/v1/auth/session')
        if (data) {
          this.applyAuthSession(data)
        } else {
          this.user = null
        }
      } catch {
        this.user = null
      } finally {
        this.sessionHydrated = true
      }
    },
  },
})
