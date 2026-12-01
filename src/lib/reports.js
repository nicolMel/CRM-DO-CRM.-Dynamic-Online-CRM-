// Report definitions shared by the CSV and Excel downloads, so both always carry the same columns.
// Amounts appear in each record's own currency, plus a PHP column (USD at the current rate) that
// is the one totalled.

import { excelDate } from './xlsx.js'
import { invoiceAmount, manilaToday } from './format.js'
import { currencyOf, toPhp } from './currency.js'

const STAGE_ORDER = ['Lead', 'Qualified', 'Proposal Sent', 'Closed Won', 'Closed Lost']
const STAGE_TONE = { Lead: 'neutral', Qualified: 'positive', 'Proposal Sent': 'positive', 'Closed Won': 'complete', 'Closed Lost': 'alert' }
const STATEMENT_TONE = { Issued: 'positive', Paid: 'complete', Delayed: 'alert', Cancelled: 'neutral' }

const number = value => (Number.isFinite(Number(value)) ? Number(value) : 0)
const generatedOn = () => new Date().toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'long', day: 'numeric' })
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const rateLine = (rate, records) => (records.some(record => currencyOf(record) === 'USD') ? ` · USD at ₱${rate.toFixed(2)} per US$1` : '')

export function dealsReport(deals, ownerFor, rate) {
  const rows = [...deals]
    .sort((a, b) => (STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)) || toPhp(b.value, currencyOf(b), rate) - toPhp(a.value, currencyOf(a), rate))
    .map(deal => {
      const value = number(deal.value)
      const currency = currencyOf(deal)
      const php = toPhp(value, currency, rate)
      const probability = number(deal.probability)
      return [
        deal.title || 'Untitled deal',
        deal.client_name || '',
        deal.stage || 'Lead',
        ownerFor(deal) || 'Unassigned',
        probability,
        currency,
        value,
        php,
        Math.round(php * probability) / 100,
        deal.expected_close || '',
      ]
    })

  return {
    filename: `eacomm-sales-report-${manilaToday()}`,
    sheetName: 'Sales report',
    title: 'EACOMM CRM · Sales Report',
    subtitle: `Generated ${generatedOn()} · ${plural(rows.length, 'deal')}${rateLine(rate, deals)}`,
    totalLabel: 'Total',
    columns: [
      { header: 'Deal', width: 34, type: 'strong' },
      { header: 'Client', width: 28, type: 'text' },
      { header: 'Stage', width: 16, type: 'status' },
      { header: 'Owner', width: 20, type: 'text' },
      { header: 'Probability', width: 13, type: 'percent' },
      { header: 'Currency', width: 11, type: 'text' },
      { header: 'Value', width: 17, type: 'amount' },
      { header: 'Value in PHP', width: 18, type: 'money', total: 'sum' },
      { header: 'Weighted (PHP)', width: 18, type: 'money', total: 'sum' },
      { header: 'Expected close', width: 17, type: 'date' },
    ],
    rows,
    tone: stage => STAGE_TONE[stage] ?? 'neutral',
  }
}

export function invoicesReport(statements, { statusFor, filter = 'All', rate }) {
  const rows = statements.map(statement => {
    const amount = invoiceAmount(statement)
    const currency = currencyOf(statement)
    const php = Number.isFinite(statement.amount_php) ? statement.amount_php : toPhp(amount, currency, rate)
    return [
      statement.invoice_number || '',
      statement.client_name || '',
      statement.deal_title ?? statement.project ?? '',
      statement.milestone_title || '',
      statement.issue_date ?? '',
      statement.due_date ?? '',
      statusFor(statement),
      currency,
      amount,
      php,
      statement.payment_reference ?? '',
    ]
  })

  return {
    filename: `eacomm-billing-statements-${manilaToday()}`,
    sheetName: 'Billing statements',
    title: 'EACOMM CRM · Billing Statements',
    subtitle: `Generated ${generatedOn()} · ${plural(rows.length, 'billing statement')} · Status: ${filter}${rateLine(rate, statements)}`,
    totalLabel: 'Total',
    columns: [
      { header: 'Statement no.', width: 16, type: 'strong' },
      { header: 'Client', width: 28, type: 'text' },
      { header: 'Project', width: 28, type: 'text' },
      { header: 'Milestones', width: 28, type: 'text' },
      { header: 'Date issued', width: 15, type: 'date' },
      { header: 'Due date', width: 15, type: 'date' },
      { header: 'Status', width: 13, type: 'status' },
      { header: 'Currency', width: 11, type: 'text' },
      { header: 'Amount', width: 17, type: 'amount' },
      { header: 'Amount in PHP', width: 18, type: 'money', total: 'sum' },
      { header: 'Payment reference', width: 24, type: 'text' },
    ],
    rows,
    tone: status => STATEMENT_TONE[status] ?? 'neutral',
  }
}

/* ---------- CSV ---------- */

const isoDay = value => {
  const serial = excelDate(value)
  return serial === null ? '' : new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10)
}

// UTF-8 with a byte-order mark (so Excel reads ₱ and accented names correctly), CRLF line endings,
// plain numbers for amounts and ISO dates, which Excel recognises as real numbers and dates.
export function reportCsv({ columns, rows }) {
  const quote = value => {
    // A leading apostrophe stops spreadsheet apps from running text like "=HYPERLINK(...)" as a formula.
    const text = String(value ?? '').replace(/^([=+\-@\t\r])/, "'$1")
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const header = columns.map(col => quote(col.type === 'money' && !/PHP/.test(col.header) ? `${col.header} (PHP)` : col.type === 'percent' ? `${col.header} (%)` : col.header))
  const body = rows.map(row => columns.map((col, i) => {
    const value = row[i]
    if (col.type === 'date') return isoDay(value)
    if (col.type === 'money' || col.type === 'amount') return number(value).toFixed(2)
    if (col.type === 'percent' || col.type === 'int') return String(number(value))
    return quote(value)
  }))
  return new Blob(['\uFEFF' + [header, ...body].map(line => line.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
}
