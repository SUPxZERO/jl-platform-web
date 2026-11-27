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
export type UpdateCurrencyRequest = ApiSchemas['UpdateCurrencyRequest']
export type ExchangeRateHistory = ApiSchemas['ExchangeRateHistory']
export type PaginatedExchangeRateHistory = ApiSchemas['PaginatedExchangeRateHistory']
export type SyncFxResponse = ApiSchemas['SyncFxResponse']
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

// M1 Core & Finance Schemas
export type Budget = ApiSchemas['Budget']
export type BudgetResponse = ApiSchemas['BudgetResponse']
export type PaginatedBudgets = ApiSchemas['PaginatedBudgets']
export type CreateBudgetRequest = ApiSchemas['CreateBudgetRequest']
export type BudgetLine = ApiSchemas['BudgetLine']
export type BudgetLineResponse = ApiSchemas['BudgetLineResponse']
export type PaginatedBudgetLines = ApiSchemas['PaginatedBudgetLines']
export type CreateBudgetLineRequest = ApiSchemas['CreateBudgetLineRequest']
export type BudgetTransfer = ApiSchemas['BudgetTransfer']
export type BudgetTransferResponse = ApiSchemas['BudgetTransferResponse']
export type PaginatedBudgetTransfers = ApiSchemas['PaginatedBudgetTransfers']
export type CreateBudgetTransferRequest = ApiSchemas['CreateBudgetTransferRequest']
export type PlanItem = ApiSchemas['PlanItem']
export type PlanItemResponse = ApiSchemas['PlanItemResponse']
export type PaginatedPlanItems = ApiSchemas['PaginatedPlanItems']
export type CreatePlanItemRequest = ApiSchemas['CreatePlanItemRequest']
export type ConvertPlanItemRequest = ApiSchemas['ConvertPlanItemRequest']
export type ConvertPlanItemResponse = ApiSchemas['ConvertPlanItemResponse']
export type RequestType = ApiSchemas['RequestType']
export type PaginatedRequestTypes = ApiSchemas['PaginatedRequestTypes']
export type Payee = ApiSchemas['Payee']
export type PayeeResponse = ApiSchemas['PayeeResponse']
export type PaginatedPayees = ApiSchemas['PaginatedPayees']
export type CreatePayeeRequest = ApiSchemas['CreatePayeeRequest']
export type UpdatePayeeRequest = ApiSchemas['UpdatePayeeRequest']
export type PaymentRequest = ApiSchemas['PaymentRequest']
export type ApprovalStep = ApiSchemas['ApprovalStep']
export type PaymentRequestResponse = ApiSchemas['PaymentRequestResponse']
export type PaginatedPaymentRequests = ApiSchemas['PaginatedPaymentRequests']
export type CreatePaymentRequest = ApiSchemas['CreatePaymentRequest']
export type Commitment = ApiSchemas['Commitment']
export type Installment = ApiSchemas['Installment']
export type CommitmentResponse = ApiSchemas['CommitmentResponse']
export type PaginatedCommitments = ApiSchemas['PaginatedCommitments']
export type CreateCommitmentRequest = ApiSchemas['CreateCommitmentRequest']
export type CreateInstallmentInput = ApiSchemas['CreateInstallmentInput']
export type Payment = ApiSchemas['Payment']
export type PaymentResponse = ApiSchemas['PaymentResponse']
export type PaginatedPayments = ApiSchemas['PaginatedPayments']
export type CreatePaymentDisbursementRequest = ApiSchemas['CreatePaymentDisbursementRequest']
export type DocumentAttachment = ApiSchemas['DocumentAttachment']
export type PaginatedDocuments = ApiSchemas['PaginatedDocuments']
export type PresignDocumentResponse = ApiSchemas['PresignDocumentResponse']
export type DocumentDownloadResponse = ApiSchemas['DocumentDownloadResponse']
export type DashboardOverviewResponse = ApiSchemas['DashboardOverviewResponse']

export interface ParsedApiError {
  code?: string
  message: string
  details?: Record<string, unknown>
}

export function extractApiError(error: unknown, fallback: string): ParsedApiError {
  if (error && typeof error === 'object' && 'error' in error) {
    const inner = (error as { error?: { code?: unknown; message?: unknown; details?: unknown } }).error
    if (inner && typeof inner === 'object') {
      return {
        code: typeof inner.code === 'string' ? inner.code : undefined,
        message: typeof inner.message === 'string' ? inner.message : fallback,
        details:
          inner.details && typeof inner.details === 'object'
            ? (inner.details as Record<string, unknown>)
            : undefined,
      }
    }
  }
  if (error instanceof Error && error.message) {
    return { message: error.message }
  }
  return { message: fallback }
}

export function useApiClient() {
  const config = useRuntimeConfig()
  return createClient<paths>({
    baseUrl: config.public.apiBaseUrl,
    credentials: 'include',
  })
}
