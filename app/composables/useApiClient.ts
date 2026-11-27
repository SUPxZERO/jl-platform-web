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

// M2 HR & Schedule Schemas
export type Employee = ApiSchemas['Employee']
export type EmployeeResponse = ApiSchemas['EmployeeResponse']
export type PaginatedEmployees = ApiSchemas['PaginatedEmployees']
export type CreateEmployeeRequest = ApiSchemas['CreateEmployeeRequest']
export type UpdateEmployeeRequest = ApiSchemas['UpdateEmployeeRequest']
export type PayrollBatch = ApiSchemas['PayrollBatch']
export type PayrollLine = ApiSchemas['PayrollLine']
export type PayrollBatchResponse = ApiSchemas['PayrollBatchResponse']
export type PayrollLinesResponse = ApiSchemas['PayrollLinesResponse']
export type PaginatedPayrollBatches = ApiSchemas['PaginatedPayrollBatches']
export type CreatePayrollBatchRequest = ApiSchemas['CreatePayrollBatchRequest']
export type CreatePayrollLineInput = ApiSchemas['CreatePayrollLineInput']
export type SubmitPayrollBatchRequest = ApiSchemas['SubmitPayrollBatchRequest']
export type ExpenseClaim = ApiSchemas['ExpenseClaim']
export type ExpenseClaimResponse = ApiSchemas['ExpenseClaimResponse']
export type PaginatedExpenseClaims = ApiSchemas['PaginatedExpenseClaims']
export type CreateExpenseClaimRequest = ApiSchemas['CreateExpenseClaimRequest']
export type ApproveExpenseClaimRequest = ApiSchemas['ApproveExpenseClaimRequest']
export type CashAdvance = ApiSchemas['CashAdvance']
export type CashAdvanceResponse = ApiSchemas['CashAdvanceResponse']
export type PaginatedCashAdvances = ApiSchemas['PaginatedCashAdvances']
export type CreateCashAdvanceRequest = ApiSchemas['CreateCashAdvanceRequest']
export type SettleCashAdvanceRequest = ApiSchemas['SettleCashAdvanceRequest']
export type LeaveRequest = ApiSchemas['LeaveRequest']
export type LeaveRequestResponse = ApiSchemas['LeaveRequestResponse']
export type PaginatedLeaveRequests = ApiSchemas['PaginatedLeaveRequests']
export type CreateLeaveRequest = ApiSchemas['CreateLeaveRequest']
export type ScheduleEvent = ApiSchemas['ScheduleEvent']
export type ScheduleEventsResponse = ApiSchemas['ScheduleEventsResponse']
export type IcsTokenResponse = ApiSchemas['IcsTokenResponse']
export type RotateIcsTokenRequest = ApiSchemas['RotateIcsTokenRequest']
export type Holiday = ApiSchemas['Holiday']
export type HolidayResponse = ApiSchemas['HolidayResponse']
export type PaginatedHolidays = ApiSchemas['PaginatedHolidays']
export type CreateHolidayRequest = ApiSchemas['CreateHolidayRequest']
export type SyncCambodiaHolidaysResponse = ApiSchemas['SyncCambodiaHolidaysResponse']

// M3 IT, Projects & Admin Studio Schemas
export type SaasSubscription = ApiSchemas['SaasSubscription']
export type PaginatedSaasSubscriptions = ApiSchemas['PaginatedSaasSubscriptions']
export type CreateSaasSubscriptionRequest = ApiSchemas['CreateSaasSubscriptionRequest']
export type UpdateSaasSubscriptionRequest = ApiSchemas['UpdateSaasSubscriptionRequest']
export type DomainSslAsset = ApiSchemas['DomainSslAsset']
export type PaginatedDomainSslAssets = ApiSchemas['PaginatedDomainSslAssets']
export type CreateDomainSslAssetRequest = ApiSchemas['CreateDomainSslAssetRequest']
export type UpdateDomainSslAssetRequest = ApiSchemas['UpdateDomainSslAssetRequest']
export type HardwareAsset = ApiSchemas['HardwareAsset']
export type PaginatedHardwareAssets = ApiSchemas['PaginatedHardwareAssets']
export type CreateHardwareAssetRequest = ApiSchemas['CreateHardwareAssetRequest']
export type UpdateHardwareAssetRequest = ApiSchemas['UpdateHardwareAssetRequest']
export type ItTicketRequest = ApiSchemas['ItTicketRequest']
export type PaginatedItTicketRequests = ApiSchemas['PaginatedItTicketRequests']
export type CreateItTicketRequest = ApiSchemas['CreateItTicketRequest']
export type UpdateItTicketRequest = ApiSchemas['UpdateItTicketRequest']
export type RouteItTicketToFinanceRequest = ApiSchemas['RouteItTicketToFinanceRequest']
export type InAppNotification = ApiSchemas['InAppNotification']
export type PaginatedInAppNotifications = ApiSchemas['PaginatedInAppNotifications']
export type CheckRenewalsResponse = ApiSchemas['CheckRenewalsResponse']
export type Project = ApiSchemas['Project']
export type PaginatedProjects = ApiSchemas['PaginatedProjects']
export type CreateProjectRequest = ApiSchemas['CreateProjectRequest']
export type UpdateProjectRequest = ApiSchemas['UpdateProjectRequest']
export type ProjectPhase = ApiSchemas['ProjectPhase']
export type ProjectActivity = ApiSchemas['ProjectActivity']
export type CreateActivityForProjectRequest = ApiSchemas['CreateActivityForProjectRequest']
export type UpdateProjectActivityRequest = ApiSchemas['UpdateProjectActivityRequest']
export type ProjectGanttResponse = ApiSchemas['ProjectGanttResponse']
export type RiskItem = ApiSchemas['RiskItem']
export type PaginatedRiskItems = ApiSchemas['PaginatedRiskItems']
export type CreateRiskItemRequest = ApiSchemas['CreateRiskItemRequest']
export type UpdateRiskItemRequest = ApiSchemas['UpdateRiskItemRequest']
export type RequestsKanbanResponse = ApiSchemas['RequestsKanbanResponse']
export type ProjectsKanbanResponse = ApiSchemas['ProjectsKanbanResponse']
export type CustomFieldDefinition = ApiSchemas['CustomFieldDefinition']
export type PaginatedCustomFieldDefinitions = ApiSchemas['PaginatedCustomFieldDefinitions']
export type CreateCustomFieldDefinitionRequest = ApiSchemas['CreateCustomFieldDefinitionRequest']
export type UpdateCustomFieldDefinitionRequest = ApiSchemas['UpdateCustomFieldDefinitionRequest']
export type ApprovalRule = ApiSchemas['ApprovalRule']
export type PaginatedApprovalRules = ApiSchemas['PaginatedApprovalRules']
export type CreateApprovalRuleRequest = ApiSchemas['CreateApprovalRuleRequest']
export type UpdateApprovalRuleRequest = ApiSchemas['UpdateApprovalRuleRequest']
export type NumberingSequence = ApiSchemas['NumberingSequence']
export type PaginatedNumberingSequences = ApiSchemas['PaginatedNumberingSequences']
export type UpsertNumberingSequenceRequest = ApiSchemas['UpsertNumberingSequenceRequest']
export type UpdateBrandingRequest = ApiSchemas['UpdateBrandingRequest']
export type RolePolicy = ApiSchemas['RolePolicy']
export type UpdateRolePolicyRequest = ApiSchemas['UpdateRolePolicyRequest']
export type ProvisionCompanyRequest = ApiSchemas['ProvisionCompanyRequest']
export type ProvisionCompanyResponse = ApiSchemas['ProvisionCompanyResponse']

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
