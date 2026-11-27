import { describe, expect, it } from 'vitest'
import {
  buildAutoColumnMapping,
  detectImportFormat,
  extractHeadersFromCsv,
  extractHeadersFromJson,
} from '../app/composables/useImportParser'

describe('import parser and column mapper', () => {
  it('detects CSV, JSON, and XLSX formats by filename', () => {
    expect(detectImportFormat('payees.xlsx')).toBe('XLSX')
    expect(detectImportFormat('statement.csv')).toBe('CSV')
    expect(detectImportFormat('lines.JSON')).toBe('JSON')
  })

  it('extracts CSV headers including quoted columns and auto-maps payee fields', () => {
    const csv = '"Code", "Name", "Bank Name", "Bank Account No"\nSUP-1,Acme,ABA,001'
    const headers = extractHeadersFromCsv(csv)
    expect(headers).toEqual(['Code', 'Name', 'Bank Name', 'Bank Account No'])

    const mapping = buildAutoColumnMapping(headers, 'PAYEE')
    expect(mapping).toEqual({
      code: 'Code',
      name: 'Name',
      bank_name: 'Bank Name',
      bank_account_no: 'Bank Account No',
    })
  })

  it('extracts headers and rows from JSON arrays or { rows } objects', () => {
    const parsed = extractHeadersFromJson(
      JSON.stringify({
        rows: [
          { category_code: 'RAW-01', name: 'Raw Sugar', approved_amount: '1500.00' },
        ],
      }),
    )
    expect(parsed.headers).toEqual(['category_code', 'name', 'approved_amount'])
    expect(parsed.rows).toHaveLength(1)
    expect(buildAutoColumnMapping(parsed.headers, 'BUDGET_LINE')).toEqual({
      category_code: 'category_code',
      name: 'name',
      approved_amount: 'approved_amount',
    })
  })
})
