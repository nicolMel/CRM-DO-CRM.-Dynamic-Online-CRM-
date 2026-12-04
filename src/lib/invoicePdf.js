import { jsPDF } from 'jspdf'
import { formatDate, invoiceAmount } from './format.js'
import { currencyOf, formatCode, toPhp } from './currency.js'
import { addressFieldsOf } from './address.js'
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

/* ---------- Billing statement (the company template, 2027billingstatement.docx) ---------- */

// Positions below are the template's, in points from the top-left of a US Letter page.
// The template is set in Verdana; the PDF uses DejaVu Sans, a free font of the same design
// family (Verdana's license does not allow putting the font file on a public website).

const COMPANY = {
  name: 'EACOMM Corporation',
  addressAfterFloor: ' Floor CyberOne Bldg. Eastwood Cyberpark',
  address: 'Bagumbayan, Quezon City, Philippines 1110',
  phone: 'Tel. (632) 8912 6745 / 7217 0372 Email: ',
  email: 'admin@eacomm.com',
  tin: 'TIN: 213-609-581-000',
  signatory: ['Maribel Villanueva', 'Administrative Director', 'EACOMM Corporation'],
  bank: { account: 'EACOMM Corporation', number: '504-7-50450515-0', bank: 'Metrobank – Eastwood City branch', swift: 'MBTCPHMM' },
}

const FONT = 'DejaVuSans'
const FONT_FILES = { normal: 'DejaVuSans.ttf', bold: 'DejaVuSans-Bold.ttf', italic: 'DejaVuSans-Oblique.ttf', bolditalic: 'DejaVuSans-BoldOblique.ttf' }

/** Reads a file from the site's public folder as base64 (fonts) or a data URL (images). */
async function loadPublic(path, as) {
  const response = await fetch(`${import.meta.env?.BASE_URL ?? '/'}${path}`)
  if (!response.ok) throw new Error(`Could not load ${path}`)
  const blob = await response.blob()
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
  return as === 'base64' ? String(dataUrl).split(',')[1] : dataUrl
}

let statementAssets
/** The statement's fonts and logo, loaded once per page visit. */
function loadStatementAssets() {
  statementAssets ??= Promise.all([
    Promise.all(Object.entries(FONT_FILES).map(async ([style, file]) => [style, file, await loadPublic(`fonts/${file}`, 'base64')])),
    loadPublic('statement-logo.png').catch(() => null),
  ]).catch(error => { statementAssets = undefined; throw error })
  return statementAssets
}

/**
 * Writes runs of [text, style] from x, wrapping at maxWidth like a Word paragraph.
 * Returns the baseline of the last line written.
 */
function flow(pdf, parts, x, y, maxWidth, lineHeight) {
  let cursor = x
  let baseline = y
  for (const [value, style = 'normal'] of parts) {
    pdf.setFont(FONT, style)
    for (const word of String(value ?? '').split(/(?<= )/)) {
      const width = pdf.getTextWidth(word)
      if (cursor > x && cursor + pdf.getTextWidth(word.trimEnd()) > x + maxWidth) { cursor = x; baseline += lineHeight }
      const shown = cursor === x ? word.trimStart() : word
      pdf.text(shown, cursor, baseline)
      cursor += cursor === x ? pdf.getTextWidth(shown) : width
    }
  }
  return baseline
}

/**
 * Builds the billing statement to match the company's Word template: letterhead, title,
 * statement number and date, recipient, one table row per milestone, total, payment terms,
 * and signatory. Cancelled and paid statements carry a stamp so a copy is never mistaken
 * for an open bill.
 */
export async function buildStatementPdf(statement, status = statement.status) {
  const [fonts, logo] = await loadStatementAssets()
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' })
  for (const [style, file, data] of fonts) { pdf.addFileToVFS(file, data); pdf.addFont(file, FONT, style) }

  const width = pdf.internal.pageSize.getWidth()
  const left = 42.6
  const right = 566.6
  const descRight = left + 354.15 // template columns: 7083 and 3396 twips
  const pad = 5.6
  const currency = currencyOf(statement)
  const items = statementItems(statement)
  const total = invoiceAmount(statement)
  const projectCost = Number(statement.deal_value) || null
  const days = Number.isFinite(statement.payment_days) ? statement.payment_days : (daysBetween(statement.issue_date, statement.due_date) ?? DEFAULT_TERM_DAYS)
  pdf.setProperties({ title: `Billing Statement ${statement.invoice_number ?? ''}`, author: COMPANY.name })
  pdf.setTextColor(0).setDrawColor(0).setLineWidth(0.5)

  // Letterhead: logo, then the company block (Century Gothic name, 8 pt details).
  if (logo) pdf.addImage(logo, 'PNG', 212.8, 28.95, 84.5, 63.75)
  const textLeft = 306.4
  drawWordmark(pdf, textLeft, 41.5, 20)
  pdf.setFont(FONT, 'normal').setFontSize(8)
  pdf.text('11', textLeft, 57.7)
  const eleven = pdf.getTextWidth('11')
  pdf.setFontSize(5).text('th', textLeft + eleven, 54.7)
  const th = pdf.getTextWidth('th')
  pdf.setFontSize(8).text(COMPANY.addressAfterFloor, textLeft + eleven + th, 57.7)
  pdf.text(COMPANY.address, textLeft, 69.0)
  pdf.text(COMPANY.phone, textLeft, 80.3)
  const emailX = textLeft + pdf.getTextWidth(COMPANY.phone)
  pdf.setTextColor(70, 120, 134).text(COMPANY.email, emailX, 80.3)
  pdf.setDrawColor(70, 120, 134).setLineWidth(0.4).line(emailX, 81.4, emailX + pdf.getTextWidth(COMPANY.email), 81.4)
  pdf.setTextColor(0).setDrawColor(0)
  pdf.text(COMPANY.tin, textLeft, 91.7)

  // Title with one continuous rule, then statement number and date issued.
  pdf.setFontSize(22).text('BILLING STATEMENT', left, 124.9)
  pdf.setLineWidth(1.32).line(left, 128.2, right, 128.2)
  pdf.setFontSize(10)
  pdf.text(`Statement Number: ${statement.invoice_number ?? ''}`, left, 143.8)
  pdf.text(`Date Issued: ${longDate(statement.issue_date)}`, left, 157.9)

  // Recipient: contact name, position, and address (street and town, then city and country).
  const fields = addressFieldsOf(statement)
  const recipient = [
    [String(statement.contact_name || statement.client_name || '').toUpperCase(), 'bold'],
    [statement.contact_position || '', 'italic'],
    [[fields.address_street, fields.address_barangay].filter(Boolean).join(', '), 'normal'],
    [[fields.address_city, fields.address_country].filter(Boolean).join(', '), 'normal'],
  ].filter(([value]) => value)
  let y = 202.1
  for (const [value, style] of recipient) {
    pdf.setFont(FONT, style)
    for (const line of pdf.splitTextToSize(value, 360)) { pdf.text(line, left, y); y += 14.1 }
  }
  y += 14.1
  flow(pdf, [['Please find below our billing statement for '], [statement.deal_title || 'the project', 'bold'], [':']], left, y, right - left, 14.1)

  // Table: grey header, one row per milestone, grey total row. Borders 0.5 pt.
  const amountCenter = (descRight + right) / 2
  const header = top => {
    pdf.setLineWidth(0.5).setFillColor(217, 217, 217)
    pdf.rect(left, top, right - left, 13.1, 'FD')
    pdf.line(descRight, top, descRight, top + 13.1)
    pdf.setFont(FONT, 'bold').setFontSize(10)
    pdf.text('Description', (left + descRight) / 2, top + 10.6, { align: 'center' })
    pdf.text('Amount', amountCenter, top + 10.6, { align: 'center' })
    return top + 13.1
  }
  y = header(y + 11.9)
  const pageBottom = 742
  for (const item of items) {
    pdf.setFontSize(10)
    const lines = [[String(item.name || 'Milestone payment').toUpperCase(), 'bold']]
    pdf.setFont(FONT, 'normal')
    for (const line of pdf.splitTextToSize(String(item.description || ''), descRight - left - pad * 2)) if (line.trim()) lines.push([line, 'normal'])
    lines.push(['', 'normal'])
    const share = Number(item.percentage)
    for (const line of pdf.splitTextToSize(share && projectCost ? `${share}% of Total Project Cost of: ${formatCode(projectCost, currency)}` : 'Milestone payment', descRight - left - pad * 2)) lines.push([line, 'normal'])
    const rowHeight = 10.8 + (lines.length - 1) * 12.2 + 2.4
    if (y + rowHeight > pageBottom) { pdf.addPage(); y = header(50) }
    pdf.setLineWidth(0.5).rect(left, y, right - left, rowHeight)
    pdf.line(descRight, y, descRight, y + rowHeight)
    lines.forEach(([value, style], i) => { if (value) pdf.setFont(FONT, style).text(value, left + pad, y + 10.8 + i * 12.2) })
    pdf.setFont(FONT, 'bold')
    const amountLines = pdf.splitTextToSize(formatCode(item.amount, currency), right - descRight - pad * 2)
    const amountTop = y + rowHeight / 2 - ((amountLines.length - 1) * 12.2) / 2 + 3.6
    amountLines.forEach((line, i) => pdf.text(line, amountCenter, amountTop + i * 12.2, { align: 'center' }))
    y += rowHeight
  }
  if (y + 12.5 > pageBottom) { pdf.addPage(); y = 50 }
  pdf.setFillColor(217, 217, 217).rect(left, y, right - left, 12.5, 'FD')
  pdf.line(descRight, y, descRight, y + 12.5)
  pdf.setFont(FONT, 'bold').setFontSize(10)
  pdf.text('Total Amount Due', descRight - pad, y + 10.6, { align: 'right' })
  pdf.text(formatCode(total, currency), amountCenter, y + 10.6, { align: 'center' })
  y += 12.5

  // Payment terms and mode of payment, in a light grey box.
  const boxHeight = 118.8
  let boxTop = y + 12.5
  if (boxTop + boxHeight > pageBottom) { pdf.addPage(); boxTop = 50 }
  pdf.setFillColor(242, 242, 242).setLineWidth(0.5).rect(left, boxTop, right - left, boxHeight, 'FD')
  pdf.setFont(FONT, 'bold').setFontSize(10).text('Payment Terms & Mode of Payment', left + pad, boxTop + 11.0)
  pdf.setFontSize(8)
  let line = flow(pdf, [['Please settle the total amount payable within '], [termWords(days), 'bold'], [' from the date of this billing statement via either of the following options:']], left + pad, boxTop + 30.9, right - left - pad * 2 - 30, 11.4)
  const bullet = (parts, at) => { pdf.setFont(FONT, 'normal').setFontSize(10).text('•', 66.3, at); pdf.setFontSize(8); flow(pdf, parts, 84.3, at, right - 84.3 - pad, 11.3) }
  line += 21.2
  bullet([['Check Payment:', 'bold'], [' Please issue a check in the amount stated above payable to '], [COMPANY.name, 'bold'], ['.']], line)
  line += 21.3
  bullet([['Bank Transfer:', 'bold']], line)
  flow(pdf, [['Account Name: '], [COMPANY.bank.account, 'bold'], ['  |  Account Number: '], [COMPANY.bank.number, 'bold']], 84.3, line + 11.2, right - 84.3, 11.3)
  flow(pdf, [['Bank: '], [COMPANY.bank.bank, 'bold'], ['  |  Swift Code: '], [COMPANY.bank.swift, 'bold']], 84.3, line + 22.7, right - 84.3, 11.3)

  // Signatory: at the template's place near the foot of a one-page statement; on a longer
  // statement, just below the payment box.
  let signTop = pdf.getNumberOfPages() === 1 ? Math.max(672.0, boxTop + boxHeight + 50) : boxTop + boxHeight + 50
  if (signTop + 30 > 760) { pdf.addPage(); signTop = 80 }
  pdf.setFontSize(10)
  pdf.setFont(FONT, 'bold').text(COMPANY.signatory[0], left, signTop)
  pdf.setFont(FONT, 'italic').text(COMPANY.signatory[1], left, signTop + 14.0)
  pdf.setFont(FONT, 'normal').text(COMPANY.signatory[2], left, signTop + 28.2)

  // A clear stamp on copies that are no longer open bills.
  if (status === 'Cancelled' || status === 'Paid') {
    const stamp = status === 'Cancelled' ? 'CANCELLED' : 'PAID'
    const color = status === 'Cancelled' ? [190, 30, 30] : [40, 110, 40]
    pdf.setPage(1)
    pdf.saveGraphicsState()
    pdf.setGState(new pdf.GState({ opacity: 0.18 }))
    pdf.setTextColor(...color).setFont(FONT, 'bold').setFontSize(96)
    pdf.text(stamp, width / 2, 470, { align: 'center', angle: 25 })
    pdf.restoreGraphicsState()
    pdf.setTextColor(...color).setFontSize(9).setFont(FONT, 'bold')
    const note = status === 'Paid'
      ? `PAID${statement.payment_reference ? ` – reference ${statement.payment_reference}` : ''}`
      : 'CANCELLED – this billing statement is void and should not be paid.'
    pdf.text(note, right, 150, { align: 'right' })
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
