import createClient from 'openapi-fetch'
import type { components, paths } from '~/api/schema'

export type ApiSchemas = components['schemas']
export type Department = ApiSchemas['Department']
export type PaginationMeta = ApiSchemas['PaginationMeta']
export type LoginResponse = ApiSchemas['LoginResponse']
export type AuthSessionResponse = ApiSchemas['AuthSessionResponse']
export type Company = ApiSchemas['Company']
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
