// Report definitions shared by the CSV and Excel downloads, so both always carry the same columns.

import { excelDate } from './xlsx.js'
import { invoiceAmount, manilaToday } from './format.js'

const STAGE_ORDER = ['Lead', 'Qualified', 'Proposal Sent', 'Closed Won', 'Closed Lost']
const STAGE_TONE = { Lead: 'neutral', Qualified: 'positive', 'Proposal Sent': 'positive', 'Closed Won': 'complete', 'Closed Lost': 'alert' }
const INVOICE_TONE = { Draft: 'neutral', Sent: 'positive', Paid: 'complete', Overdue: 'alert', Void: 'alert' }

const number = value => (Number.isFinite(Number(value)) ? Number(value) : 0)
const generatedOn = () => new Date().toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'long', day: 'numeric' })
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export function dealsReport(deals, ownerFor) {
  const rows = [...deals]
    .sort((a, b) => (STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)) || number(b.value) - number(a.value))
    .map(deal => {
      const value = number(deal.value)
      const probability = number(deal.probability)
      return [
        deal.title || 'Untitled deal',
        deal.client_name || '',
        deal.stage || 'Lead',
        ownerFor(deal) || 'Unassigned',
        probability,
        value,
        Math.round(value * probability) / 100,
        deal.expected_close || '',
      ]
    })

  return {
    filename: `eacomm-sales-report-${manilaToday()}`,
    sheetName: 'Sales report',
    title: 'EACOMM CRM · Sales Report',
    subtitle: `Generated ${generatedOn()} · ${plural(rows.length, 'deal')}`,
    totalLabel: 'Total',
    columns: [
      { header: 'Deal', width: 34, type: 'strong' },
      { header: 'Client', width: 28, type: 'text' },
      { header: 'Stage', width: 16, type: 'status' },
      { header: 'Owner', width: 20, type: 'text' },
      { header: 'Probability', width: 13, type: 'percent' },
      { header: 'Value', width: 18, type: 'money', total: 'sum' },
      { header: 'Weighted value', width: 18, type: 'money', total: 'sum' },
      { header: 'Expected close', width: 17, type: 'date' },
    ],
    rows,
    tone: stage => STAGE_TONE[stage] ?? 'neutral',
  }
}

export function invoicesReport(invoices, { statusFor, filter = 'All' }) {
  const rows = invoices.map(invoice => [
    invoice.invoice_number || '',
    invoice.client_name || '',
    invoice.deal_title ?? invoice.project ?? '',
    invoice.issue_date ?? '',
    invoice.due_date ?? '',
    statusFor(invoice),
    invoiceAmount(invoice),
    invoice.payment_reference ?? '',
  ])

  return {
    filename: `eacomm-invoices-${manilaToday()}`,
    sheetName: 'Invoices',
    title: 'EACOMM CRM · Invoices',
    subtitle: `Generated ${generatedOn()} · ${plural(rows.length, 'invoice')} · Status: ${filter}`,
    totalLabel: 'Total',
    columns: [
      { header: 'Invoice', width: 16, type: 'strong' },
      { header: 'Client', width: 28, type: 'text' },
      { header: 'Project', width: 30, type: 'text' },
      { header: 'Issue date', width: 15, type: 'date' },
      { header: 'Due date', width: 15, type: 'date' },
      { header: 'Status', width: 13, type: 'status' },
      { header: 'Amount', width: 18, type: 'money', total: 'sum' },
      { header: 'Payment reference', width: 24, type: 'text' },
    ],
    rows,
    tone: status => INVOICE_TONE[status] ?? 'neutral',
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
  const header = columns.map(col => quote(col.type === 'money' ? `${col.header} (PHP)` : col.type === 'percent' ? `${col.header} (%)` : col.header))
  const body = rows.map(row => columns.map((col, i) => {
    const value = row[i]
    if (col.type === 'date') return isoDay(value)
    if (col.type === 'money') return number(value).toFixed(2)
    if (col.type === 'percent' || col.type === 'int') return String(number(value))
    return quote(value)
  }))
  return new Blob(['﻿' + [header, ...body].map(line => line.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
}
