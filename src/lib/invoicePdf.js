import { jsPDF } from 'jspdf'
import { formatDate, invoiceAmount } from './format.js'
import { currencyOf, formatCode, toPhp } from './currency.js'
import { addressLines } from './address.js'
import { longDate, statementItems, termWords, daysBetween, DEFAULT_TERM_DAYS } from './statements.js'
import { WORDMARK } from './wordmark.js'

/** Draws the company name in Century Gothic (stored as outlines) with its baseline at y. */
function drawWordmark(pdf, x, y, size) {
  const k = size / 1000
  const ops = []
  for (const [, op, numbers] of WORDMARK.path.matchAll(/([mlch])([-\d,]*)/g)) {
    const n = numbers ? numbers.split(',').map(v => Number(v) * k) : []
    for (let i = 0; i < n.length; i += 2) { n[i] += x; n[i + 1] += y }
    ops.push({ op, c: n })
  }
  pdf.setFillColor(pdf.getTextColor())
  pdf.path(ops).fill()
  return WORDMARK.width * k
}

const amountFormatter = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pesoValue = value => ({ peso: Number(value ?? 0) })
const pesoLabel = amount => 'P' + amountFormatter.format(Number(amount ?? 0))

// jsPDF's built-in fonts have no ₱ glyph, so the sign is drawn: a P with two short bars.
function drawPeso(pdf, amount, x, y, align = 'left') {
  const label = pesoLabel(amount)
  const size = pdf.getFontSize()
  const start = align === 'right' ? x - pdf.getTextWidth(label) : x
  pdf.text(label, start, y)
  const pWidth = pdf.getTextWidth('P')
  const previousWidth = pdf.getLineWidth()
  pdf.setDrawColor(pdf.getTextColor()).setLineWidth(size * 0.06)
  for (const height of [0.6, 0.45]) pdf.line(start - size * 0.07, y - size * height, start + pWidth * 0.95, y - size * height)
  pdf.setLineWidth(previousWidth)
}
const ascii = value => String(value ?? '').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?')
const green = [31, 61, 27]

/* ---------- Billing statement (the company template) ---------- */

const COMPANY = {
  name: 'EACOMM Corporation',
  address: ['11th Floor CyberOne Bldg. Eastwood Cyberpark', 'Bagumbayan, Quezon City, Philippines 1110'],
  contact: 'Tel. (632) 8912 6745 / 7217 0372  Email: admin@eacomm.com',
  tin: 'TIN: 213-609-581-000',
  signatory: ['Maribel Villanueva', 'Administrative Director', 'EACOMM Corporation'],
  bank: { account: 'EACOMM Corporation', number: '504-7-50450515-0', bank: 'Metrobank - Eastwood City branch', swift: 'MBTCPHMM' },
}

let logoData
/** The EACOMM mark as a data URL, loaded once from the site's public folder. */
async function loadLogo() {
  if (logoData !== undefined) return logoData
  try {
    const response = await fetch(`${import.meta.env?.BASE_URL ?? '/'}eacomm-mark.png`)
    const blob = await response.blob()
    logoData = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch {
    logoData = null
  }
  return logoData
}

/** Writes runs of [text, style] on one line, left to right; style is 'normal' | 'bold' | 'italic'. */
function runs(pdf, parts, x, y) {
  let left = x
  for (const [value, style = 'normal'] of parts) {
    pdf.setFont('helvetica', style)
    pdf.text(ascii(value), left, y)
    left += pdf.getTextWidth(ascii(value))
  }
}

/**
 * Builds the billing statement exactly in the order of the company template: letterhead, title,
 * statement number and date, recipient, one row per milestone, total, payment terms, signatory.
 * Cancelled and paid statements carry a stamp so a copy is never mistaken for an open bill.
 */
export async function buildStatementPdf(statement, status = statement.status) {
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' })
  const width = pdf.internal.pageSize.getWidth()
  const left = 43
  const right = width - 45
  const tableWidth = right - left
  const descWidth = tableWidth * 0.676
  const currency = currencyOf(statement)
  const items = statementItems(statement)
  const total = invoiceAmount(statement)
  const projectCost = Number(statement.deal_value) || null
  const days = Number.isFinite(statement.payment_days) ? statement.payment_days : (daysBetween(statement.issue_date, statement.due_date) ?? DEFAULT_TERM_DAYS)
  pdf.setProperties({ title: `Billing Statement ${statement.invoice_number ?? ''}`, author: COMPANY.name })
  pdf.setTextColor(0)

  // Letterhead: the logo, as tall as the company block beside it, then the block itself.
  const logo = await loadLogo()
  const textLeft = left + 262
  const nameSize = 20
  const nameBaseline = 48
  const details = [...COMPANY.address, COMPANY.contact, COMPANY.tin]
  const blockTop = nameBaseline - WORDMARK.capHeight / 1000 * nameSize
  const blockBottom = 62 + (details.length - 1) * 10 + 2
  // eacomm-mark.png is 300 x 300 with the mark itself at x 9-290, y 51-247; scale it so the
  // mark (not the empty space around it) spans the block's height, never stretched.
  const scale = (blockBottom - blockTop) / 196
  if (logo) pdf.addImage(logo, 'PNG', textLeft - 14 - 290 * scale, blockTop - 51 * scale, 300 * scale, 300 * scale)
  drawWordmark(pdf, textLeft, nameBaseline, nameSize)
  pdf.setFont('helvetica', 'normal').setFontSize(8)
  details.forEach((line, i) => pdf.text(ascii(line), textLeft, 62 + i * 10))

  // Title, statement number, and date issued.
  let y = 132
  pdf.setFontSize(22)
  pdf.text('BILLING STATEMENT', left, y)
  // One even rule under the title, across the full width of the page content.
  pdf.setLineWidth(.8).setDrawColor(0).line(left, y + 5, right, y + 5)
  pdf.setFontSize(10)
  y += 20
  pdf.text(`Statement Number: ${ascii(statement.invoice_number)}`, left, y)
  y += 13
  pdf.text(`Date Issued: ${longDate(statement.issue_date)}`, left, y)

  // Recipient: primary contact, position, company, and the four address lines.
  y += 30
  const recipient = [
    [statement.contact_name || statement.client_name || '', 'bold'],
    [statement.contact_position || '', 'italic'],
    [statement.contact_name ? statement.client_name : '', 'normal'],
    ...addressLines(statement).map(line => [line, 'normal']),
  ].filter(([value]) => value)
  if (!addressLines(statement).length && statement.client_address) recipient.push([statement.client_address, 'normal'])
  for (const [value, style] of recipient) {
    pdf.setFont('helvetica', style)
    for (const line of pdf.splitTextToSize(ascii(value), 300)) { pdf.text(line, left, y); y += 12.5 }
  }
  y += 14
  runs(pdf, [['Please find below our billing statement for '], [statement.deal_title || 'the project', 'bold'], [':']], left, y)

  // Table: header, one row per milestone, total.
  y += 10
  const cellPad = 6
  pdf.setLineWidth(.5).setDrawColor(0)
  pdf.setFillColor(217, 217, 217).rect(left, y, tableWidth, 18, 'FD')
  pdf.line(left + descWidth, y, left + descWidth, y + 18)
  pdf.setFont('helvetica', 'bold').setFontSize(10)
  pdf.text('Description', left + descWidth / 2, y + 12.5, { align: 'center' })
  pdf.text('Amount', left + descWidth + (tableWidth - descWidth) / 2, y + 12.5, { align: 'center' })
  y += 18

  for (const item of items) {
    const lines = []
    lines.push([item.name || 'Milestone payment', 'bold'])
    for (const line of pdf.splitTextToSize(ascii(item.description || ''), descWidth - cellPad * 2)) if (line) lines.push([line, 'normal'])
    lines.push(['', 'normal'])
    const share = Number(item.percentage)
    lines.push([share && projectCost ? `${share}% of Total Project Cost of: ${formatCode(projectCost, currency)}` : 'Milestone payment', 'normal'])
    const rowHeight = cellPad * 2 + lines.length * 12.5
    pdf.rect(left, y, tableWidth, rowHeight)
    pdf.line(left + descWidth, y, left + descWidth, y + rowHeight)
    pdf.setFontSize(10)
    lines.forEach(([value, style], i) => { pdf.setFont('helvetica', style); pdf.text(value, left + cellPad, y + cellPad + 9 + i * 12.5) })
    pdf.setFont('helvetica', 'bold')
    pdf.text(formatCode(item.amount, currency), left + descWidth + (tableWidth - descWidth) / 2, y + rowHeight - cellPad - 3, { align: 'center' })
    y += rowHeight
  }

  pdf.setFillColor(217, 217, 217).rect(left, y, tableWidth, 20, 'FD')
  pdf.line(left + descWidth, y, left + descWidth, y + 20)
  pdf.setFont('helvetica', 'bold')
  pdf.text('Total Amount Due', left + descWidth - cellPad, y + 13.5, { align: 'right' })
  pdf.text(formatCode(total, currency), left + descWidth + (tableWidth - descWidth) / 2, y + 13.5, { align: 'center' })
  y += 20 + 14

  // Payment terms and mode of payment, on a light grey panel.
  const termsTop = y
  const termsHeight = 112
  pdf.setFillColor(242, 242, 242).rect(left, termsTop, tableWidth, termsHeight, 'FD')
  y = termsTop + 16
  pdf.setFont('helvetica', 'bold').setFontSize(10)
  pdf.text('Payment Terms & Mode of Payment', left + cellPad, y)
  pdf.setFontSize(8)
  y += 16
  runs(pdf, [['Please settle the total amount payable within '], [termWords(days), 'bold'], [' from the date of this billing statement via either of the following options:']], left + cellPad, y)
  y += 18
  const bullet = (parts, at) => { pdf.setFont('helvetica', 'normal').text('-', left + 16, at); runs(pdf, parts, left + 26, at) }
  bullet([['Check Payment:', 'bold'], [' Please issue a check in the amount stated above payable to '], [COMPANY.name, 'bold'], ['.']], y)
  y += 18
  bullet([['Bank Transfer:', 'bold']], y)
  y += 11
  runs(pdf, [['Account Name: '], [COMPANY.bank.account, 'bold'], ['  |  Account Number: '], [COMPANY.bank.number, 'bold']], left + 26, y)
  y += 11
  runs(pdf, [['Bank: '], [COMPANY.bank.bank, 'bold'], ['  |  Swift Code: '], [COMPANY.bank.swift, 'bold']], left + 26, y)

  // Signatory.
  y = termsTop + termsHeight + 70
  pdf.setFontSize(10)
  runs(pdf, [[COMPANY.signatory[0], 'bold']], left, y)
  runs(pdf, [[COMPANY.signatory[1], 'italic']], left, y + 12.5)
  runs(pdf, [[COMPANY.signatory[2]]], left, y + 25)

  // A clear stamp on copies that are no longer open bills.
  if (status === 'Cancelled' || status === 'Paid') {
    const stamp = status === 'Cancelled' ? 'CANCELLED' : 'PAID'
    const color = status === 'Cancelled' ? [190, 30, 30] : [40, 110, 40]
    pdf.saveGraphicsState()
    pdf.setGState(new pdf.GState({ opacity: 0.18 }))
    pdf.setTextColor(...color).setFont('helvetica', 'bold').setFontSize(96)
    pdf.text(stamp, width / 2, 470, { align: 'center', angle: 25 })
    pdf.restoreGraphicsState()
    pdf.setTextColor(...color).setFontSize(9).setFont('helvetica', 'bold')
    const note = status === 'Paid'
      ? `PAID${statement.payment_reference ? ` - reference ${statement.payment_reference}` : ''}`
      : 'CANCELLED - this billing statement is void and should not be paid.'
    pdf.text(ascii(note), right, 150, { align: 'right' })
    pdf.setTextColor(0)
  }
  return pdf
}

export async function downloadStatementPdf(statement, status) {
  const pdf = await buildStatementPdf(statement, status)
  pdf.save(`Billing-Statement-${statement.invoice_number || 'draft'}.pdf`)
}

/* ---------- Report PDFs ---------- */

function buildReportPdf({ title, summary, empty, columnLayout, rows }) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' })
  const width = pdf.internal.pageSize.getWidth()
  const height = pdf.internal.pageSize.getHeight()
  const margin = 36
  const tableWidth = width - margin * 2
  const tableTop = 103
  const tableHeaderHeight = 27
  const pageBottom = height - 44
  const textSize = 9.5
  const lineHeight = 13
  const cellPadding = 8
  const linesPerPage = Math.floor((pageBottom - tableTop - tableHeaderHeight - 2 * cellPadding) / lineHeight)
  let left = margin
  const columns = columnLayout.map(([label, fixedWidth, align = 'left']) => {
    const columnWidth = fixedWidth ?? width - margin - left
    const x = align === 'right' ? left + columnWidth - cellPadding : left + cellPadding
    left += columnWidth
    return { label, width: columnWidth, align, x }
  })

  function drawPageHeader() {
    pdf.setFillColor(...green).rect(0, 0, width, 7, 'F')
    pdf.setFont('helvetica', 'bold').setFontSize(24).setTextColor(...green)
    pdf.text(title, margin, 53)
    pdf.setFontSize(12).text('EACOMM Corporation', width - margin, 51, { align: 'right' })
    pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(85)
    pdf.text(summary, margin, 75)

    pdf.setFillColor(...green).rect(margin, tableTop, tableWidth, tableHeaderHeight, 'F')
    pdf.setFont('helvetica', 'bold').setFontSize(textSize).setTextColor(255)
    for (const { label, x, align } of columns) {
      pdf.text(label, x, tableTop + 17, { align })
    }
    pdf.setFont('helvetica', 'normal').setFontSize(textSize).setTextColor(22, 35, 28)
    return tableTop + tableHeaderHeight
  }

  pdf.setProperties({ title: `EACOMM ${title.toLowerCase()}` })
  let y = drawPageHeader()
  if (!rows.length) {
    pdf.text(empty, margin + cellPadding, y + 23)
  }

  for (const [index, values] of rows.entries()) {
    const cellLines = columns.map((column, columnIndex) => {
      const raw = values[columnIndex]
      if (raw && typeof raw === 'object' && 'peso' in raw) return [raw]
      if (raw && typeof raw === 'object' && 'code' in raw) return [ascii(raw.code)]
      const value = String(raw ?? '').replace(/\s+/g, ' ').trim()
      return pdf.splitTextToSize(ascii(value || '-'), column.width - 2 * cellPadding)
    })
    const rowLines = Math.max(...cellLines.map(lines => lines.length))

    for (let offset = 0; offset < rowLines; offset += linesPerPage) {
      const lineCount = Math.min(rowLines - offset, linesPerPage)
      const rowHeight = lineCount * lineHeight + 2 * cellPadding
      if (y + rowHeight > pageBottom) {
        pdf.addPage()
        y = drawPageHeader()
      }
      if (index % 2 === 1) {
        pdf.setFillColor(241, 244, 238).rect(margin, y, tableWidth, rowHeight, 'F')
      }
      for (const [columnIndex, { x, align }] of columns.entries()) {
        const lines = cellLines[columnIndex].slice(offset, offset + lineCount)
        if (lines[0] && typeof lines[0] === 'object') drawPeso(pdf, lines[0].peso, x, y + cellPadding + textSize, align)
        else pdf.text(lines, x, y + cellPadding + textSize, { align, lineHeightFactor: lineHeight / textSize })
      }
      y += rowHeight
      pdf.setDrawColor(225, 229, 222).line(margin, y, width - margin, y)
    }
  }

  const pageCount = pdf.getNumberOfPages()
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page).setFontSize(9).setTextColor(85)
    pdf.text(`Page ${page} of ${pageCount}`, width - margin, height - 23, { align: 'right' })
  }
  return pdf
}

const amountCell = (value, currency) => (currency === 'USD' ? { code: formatCode(value, 'USD') } : pesoValue(value))
const rateSummary = (rate, records) => (records.some(record => currencyOf(record) === 'USD') ? ` · USD at P${Number(rate).toFixed(2)} per US$1` : '')

export function buildInvoicesPdf(statements, { filter = 'All', statusFor = statement => statement.status, rate } = {}) {
  const count = `${statements.length} ${statements.length === 1 ? 'billing statement' : 'billing statements'}`
  return buildReportPdf({
    title: 'Billing statements',
    summary: `${filter === 'All' ? 'All statuses' : ascii(filter)} · ${count}${rateSummary(rate, statements)}`,
    empty: filter === 'All' ? 'No billing statements to export.' : 'No billing statements match this filter.',
    columnLayout: [
      ['Statement no.', 84], ['Client', 120], ['Project', 132], ['Issued', 66], ['Due', 66],
      ['Amount', 96, 'right'], ['In PHP', 90, 'right'], ['Status'],
    ],
    rows: statements.map(statement => {
      const amount = invoiceAmount(statement)
      const currency = currencyOf(statement)
      const php = Number.isFinite(statement.amount_php) ? statement.amount_php : toPhp(amount, currency, rate)
      return [
        statement.invoice_number, statement.client_name, statement.deal_title ?? statement.project,
        formatDate(statement.issue_date).replace('—', '-'), formatDate(statement.due_date).replace('—', '-'),
        amountCell(amount, currency), pesoValue(php), statusFor(statement),
      ]
    }),
  })
}

export function downloadInvoicesPdf(statements, options) {
  buildInvoicesPdf(statements, options).save('eacomm-billing-statements.pdf')
}

export function buildDealsPdf(deals, rate) {
  return buildReportPdf({
    title: 'Sales pipeline report',
    summary: `${deals.length} ${deals.length === 1 ? 'deal' : 'deals'}${rateSummary(rate, deals)}`,
    empty: 'No deals to export.',
    columnLayout: [['Deal', 240], ['Client', 190], ['Stage', 110], ['Value', 110, 'right'], ['In PHP', undefined, 'right']],
    rows: deals.map(deal => {
      const value = Number(deal.value)
      const known = deal.value != null && deal.value !== '' && Number.isFinite(value)
      const currency = currencyOf(deal)
      return [
        deal.title, deal.client_name, deal.stage,
        known ? amountCell(value, currency) : '-',
        known ? pesoValue(toPhp(value, currency, rate)) : '-',
      ]
    }),
  })
}

export function downloadDealsPdf(deals, rate) {
  buildDealsPdf(deals, rate).save('eacomm-sales-report.pdf')
}
