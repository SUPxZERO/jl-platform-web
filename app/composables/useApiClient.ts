import createClient from 'openapi-fetch'
import type { components, paths } from '~/api/schema'

export type ApiSchemas = components['schemas']
export type ApiError = ApiSchemas['ApiError']
export type HealthResponse = ApiSchemas['HealthResponse']
export type Department = ApiSchemas['Department']
export type DepartmentResponse = ApiSchemas['DepartmentResponse']
export type PaginatedDepartments = ApiSchemas['PaginatedDepartments']
export type CreateDepartmentRequest = ApiSchemas['CreateDepartmentRequest']
export type Currency = ApiSchemas['Currency']
export type CurrencyResponse = ApiSchemas['CurrencyResponse']
export type PaginatedCurrencies = ApiSchemas['PaginatedCurrencies']
export type CreateCurrencyRequest = ApiSchemas['CreateCurrencyRequest']
export type AuditLog = ApiSchemas['AuditLog']
export type PaginatedAuditLogs = ApiSchemas['PaginatedAuditLogs']
export type PaginationMeta = ApiSchemas['PaginationMeta']
export type LoginResponse = ApiSchemas['LoginResponse']
export type AuthSessionResponse = ApiSchemas['AuthSessionResponse']
export type Company = ApiSchemas['Company']
export type CompanyResponse = ApiSchemas['CompanyResponse']
export type UpdateCompanyRequest = ApiSchemas['UpdateCompanyRequest']
export type UserSummary = ApiSchemas['UserSummary']
export type MembershipSummary = ApiSchemas['MembershipSummary']
export type KhmerPdfPreviewRequest = ApiSchemas['KhmerPdfPreviewRequest']

export function useApiClient() {
  const config = useRuntimeConfig()
  return createClient<paths>({
    baseUrl: config.public.apiBaseUrl,
    credentials: 'include',
  })
}
