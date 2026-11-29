import { jsPDF } from 'jspdf'
import { formatDate, invoiceAmount } from './format.js'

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
const ascii = value => String(value ?? '').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?')
const green = [31, 61, 27]

export function buildInvoicePdf(invoice, status = invoice.status) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const width = pdf.internal.pageSize.getWidth()
  const margin = 48
  const right = width - margin
  const text = (value, x, y, options) => pdf.text(ascii(value), x, y, options)

  pdf.setFillColor(...green)
  pdf.rect(0, 0, width, 8, 'F')

  pdf.setFont('helvetica', 'bold').setFontSize(24).setTextColor(...green)
  text('EACOMM', margin, 62)
  pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90)
  text('EACOMM Corporation', margin, 78)

  pdf.setFont('helvetica', 'bold').setFontSize(20).setTextColor(22, 35, 28)
  text('BILLING STATEMENT', right, 62, { align: 'right' })
  pdf.setFont('helvetica', 'normal').setFontSize(11).setTextColor(60)
  text(`No. ${invoice.invoice_number ?? ''}`, right, 80, { align: 'right' })
  text(`Status: ${status ?? ''}`, right, 96, { align: 'right' })

  pdf.setDrawColor(210).line(margin, 112, right, 112)

  pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(120)
  text('BILLED TO', margin, 136)
  pdf.setFont('helvetica', 'bold').setFontSize(13).setTextColor(22, 35, 28)
  text(invoice.client_name || '-', margin, 154)
  pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(60)
  const address = pdf.splitTextToSize(ascii(invoice.client_address || 'No address on file'), 250)
  pdf.text(address, margin, 170)
  text(`TIN: ${invoice.client_tin || '-'}`, margin, 170 + address.length * 13 + 4)

  pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(120)
  text('ISSUE DATE', 350, 136); text('DUE DATE', 450, 136)
  pdf.setFont('helvetica', 'normal').setFontSize(11).setTextColor(22, 35, 28)
  text(formatDate(invoice.issue_date), 350, 154); text(formatDate(invoice.due_date), 450, 154)

  const tableTop = 240
  pdf.setFillColor(...green).rect(margin, tableTop, right - margin, 26, 'F')
  pdf.setFont('helvetica', 'bold').setFontSize(10).setTextColor(255)
  text('Description', margin + 10, tableTop + 17)
  text('Amount', right - 10, tableTop + 17, { align: 'right' })

  const project = invoice.deal_title ?? invoice.project ?? ''
  const line = [project, invoice.milestone_title].filter(Boolean).join(' - ') || 'Professional services'
  const lines = pdf.splitTextToSize(ascii(line), right - margin - 150)
  pdf.setFont('helvetica', 'normal').setFontSize(11).setTextColor(22, 35, 28)
  pdf.text(lines, margin + 10, tableTop + 46)
  drawPeso(pdf, invoiceAmount(invoice), right - 10, tableTop + 46, 'right')
  const rowBottom = tableTop + 46 + lines.length * 14 + 8
  pdf.setDrawColor(220).line(margin, rowBottom, right, rowBottom)

  pdf.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...green)
  text('TOTAL DUE', right - 190, rowBottom + 30)
  drawPeso(pdf, invoiceAmount(invoice), right, rowBottom + 30, 'right')

  if (invoice.payment_reference) {
    pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90)
    text(`Payment reference: ${invoice.payment_reference}`, margin, rowBottom + 30)
  }

  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(130)
  text('Please settle by the due date and quote the statement number on your payment.', margin, 780)
  text('EACOMM Corporation', margin, 794)
  return pdf
}

export function downloadInvoicePdf(invoice, status) {
  buildInvoicePdf(invoice, status).save(`${invoice.invoice_number || 'invoice'}.pdf`)
}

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

export function buildInvoicesPdf(invoices, { filter = 'All', statusFor = invoice => invoice.status } = {}) {
  const count = `${invoices.length} ${invoices.length === 1 ? 'invoice' : 'invoices'}`
  return buildReportPdf({
    title: 'Invoice report',
    summary: `${filter === 'All' ? 'All statuses' : ascii(filter)} · ${count}`,
    empty: filter === 'All' ? 'No invoices to export.' : 'No invoices match this filter.',
    columnLayout: [
      ['Invoice', 88], ['Client', 123], ['Project', 142], ['Issue date', 68], ['Due date', 68],
      ['Amount', 98, 'right'], ['Status', 65], ['Payment reference'],
    ],
    rows: invoices.map(invoice => [
      invoice.invoice_number, invoice.client_name, invoice.deal_title ?? invoice.project,
      formatDate(invoice.issue_date).replace('—', '-'), formatDate(invoice.due_date).replace('—', '-'),
      pesoValue(invoiceAmount(invoice)), statusFor(invoice), invoice.payment_reference,
    ]),
  })
}

export function downloadInvoicesPdf(invoices, options) {
  buildInvoicesPdf(invoices, options).save('eacomm-invoices.pdf')
}

export function buildDealsPdf(deals) {
  return buildReportPdf({
    title: 'Sales pipeline report',
    summary: `${deals.length} ${deals.length === 1 ? 'deal' : 'deals'}`,
    empty: 'No deals to export.',
    columnLayout: [['Deal', 290], ['Client', 220], ['Stage', 130], ['Value', undefined, 'right']],
    rows: deals.map(deal => {
      const value = Number(deal.value)
      return [
        deal.title, deal.client_name, deal.stage,
        deal.value != null && deal.value !== '' && Number.isFinite(value) ? pesoValue(value) : '-',
      ]
    }),
  })
}

export function downloadDealsPdf(deals) {
  buildDealsPdf(deals).save('eacomm-sales-report.pdf')
}
