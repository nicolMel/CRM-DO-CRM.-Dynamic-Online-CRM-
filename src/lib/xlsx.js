// A small, dependency-free writer for formatted Excel (.xlsx) reports.
// An .xlsx file is a zip of XML parts; this builds those parts and zips them uncompressed.

import { manilaToday } from './format.js'

const enc = new TextEncoder()
const esc = value => String(value ?? '')
  // XML cannot contain these control characters, so they are dropped.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/* ---------- zip (stored, no compression) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let crc = 0xFFFFFFFF
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8)
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function zip(files) {
  const now = new Date()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const chunks = []
  const central = []
  let offset = 0

  for (const [name, text] of files) {
    const nameBytes = enc.encode(name)
    const data = enc.encode(text)
    const crc = crc32(data)

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034B50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true)
    local.setUint16(8, 0, true)
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, nameBytes.length, true)
    local.setUint16(28, 0, true)
    chunks.push(new Uint8Array(local.buffer), nameBytes, data)

    const entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014B50, true)
    entry.setUint16(4, 20, true)
    entry.setUint16(6, 20, true)
    entry.setUint16(8, 0x0800, true)
    entry.setUint16(10, 0, true)
    entry.setUint16(12, time, true)
    entry.setUint16(14, date, true)
    entry.setUint32(16, crc, true)
    entry.setUint32(20, data.length, true)
    entry.setUint32(24, data.length, true)
    entry.setUint16(28, nameBytes.length, true)
    entry.setUint32(42, offset, true)
    central.push(new Uint8Array(entry.buffer), nameBytes)

    offset += 30 + nameBytes.length + data.length
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054B50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)

  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

/* ---------- styles ---------- */

// Cell style indexes (positions in cellXfs below).
const S = {
  title: 1, subtitle: 2, head: 3, headNum: 4,
  text: 5, strong: 6, money: 7, date: 8, percent: 9, int: 10,
  totalLabel: 11, totalMoney: 12, totalInt: 13,
  positive: 14, complete: 15, alert: 16, neutral: 17, headCenter: 18, amount: 19,
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3">
<numFmt numFmtId="164" formatCode="&quot;₱&quot;#,##0.00"/>
<numFmt numFmtId="165" formatCode="mmm d, yyyy"/>
<numFmt numFmtId="166" formatCode="0&quot;%&quot;"/>
</numFmts>
<fonts count="8">
<font><sz val="11"/><color rgb="FF17201B"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="18"/><color rgb="FF1F3D1B"/><name val="Cambria"/><family val="1"/></font>
<font><sz val="10"/><color rgb="FF5D665F"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF17201B"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FF2F6529"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FFA50000"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FF5D665F"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="8">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F3D1B"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF5F3EE"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEDF3EB"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDEE9DA"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFDEBEB"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1EFE9"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="3">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="FFE5E1D8"/></bottom><diagonal/></border>
<border><left/><right/><top style="medium"><color rgb="FF1F3D1B"/></top><bottom/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="20">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="164" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="3" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

/* ---------- cells ---------- */

const colName = index => {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30)

// Accepts 'YYYY-MM-DD', a Date, or a Firestore Timestamp; returns an Excel date serial or null.
export function excelDate(value) {
  if (value == null || value === '') return null
  let day = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
  if (!day) {
    const date = value?.toDate?.() ?? new Date(value)
    if (!Number.isFinite(date.getTime())) return null
    day = manilaToday(date)
  }
  const [y, m, d] = day.split('-').map(Number)
  return (Date.UTC(y, m - 1, d) - EXCEL_EPOCH) / 86400000
}

const TYPE_STYLE = { text: S.text, strong: S.strong, money: S.money, date: S.date, percent: S.percent, int: S.int, amount: S.amount }
const NUMERIC = new Set(['money', 'percent', 'int', 'amount'])

function cell(ref, value, style) {
  if (value == null || value === '') return `<c r="${ref}" s="${style}"/>`
  if (typeof value === 'number') return Number.isFinite(value) ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}"/>`
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`
}

/**
 * columns: [{ header, width, type: 'text'|'strong'|'money'|'amount'|'date'|'percent'|'int'|'status', total?: 'sum'|'count' }]
 * ('money' is PHP with the ₱ sign; 'amount' is a plain 2-decimal number for any currency)
 * rows: arrays of raw values (numbers for money/percent/int, date input for date)
 * tone: (value) => 'positive'|'complete'|'alert'|'neutral', used for 'status' columns
 */
export function buildReport({ sheetName, title, subtitle, columns, rows, tone = () => 'neutral', totalLabel = 'Total' }) {
  const last = colName(columns.length - 1)
  const headRow = 4
  const firstData = headRow + 1
  const lastData = headRow + rows.length
  const xml = []

  xml.push(`<row r="1" ht="30" customHeight="1">${cell('A1', title, S.title)}</row>`)
  xml.push(`<row r="2" ht="18" customHeight="1">${cell('A2', subtitle, S.subtitle)}</row>`)
  xml.push(`<row r="${headRow}" ht="26" customHeight="1">${columns.map((col, i) =>
    cell(`${colName(i)}${headRow}`, col.header, NUMERIC.has(col.type) ? S.headNum : col.type === 'status' ? S.headCenter : S.head)).join('')}</row>`)

  rows.forEach((row, r) => {
    const n = firstData + r
    xml.push(`<row r="${n}" ht="22" customHeight="1">${columns.map((col, i) => {
      const ref = `${colName(i)}${n}`
      const raw = row[i]
      if (col.type === 'status') return cell(ref, raw, S[tone(raw)] ?? S.neutral)
      if (col.type === 'date') return cell(ref, excelDate(raw), S.date)
      if (NUMERIC.has(col.type)) {
        const number = raw === '' || raw == null ? null : Number(raw)
        return cell(ref, Number.isFinite(number) ? number : null, TYPE_STYLE[col.type])
      }
      return cell(ref, raw, TYPE_STYLE[col.type] ?? S.text)
    }).join('')}</row>`)
  })

  const hasTotals = rows.length > 0 && columns.some(col => col.total)
  if (hasTotals) {
    const n = lastData + 1
    xml.push(`<row r="${n}" ht="24" customHeight="1">${columns.map((col, i) => {
      const ref = `${colName(i)}${n}`
      const range = `${colName(i)}${firstData}:${colName(i)}${lastData}`
      if (col.total === 'sum') {
        const sum = rows.reduce((total, row) => total + (Number(row[i]) || 0), 0)
        return `<c r="${ref}" s="${col.type === 'money' ? S.totalMoney : S.totalInt}"><f>SUBTOTAL(109,${range})</f><v>${sum}</v></c>`
      }
      if (col.total === 'count') return `<c r="${ref}" s="${S.totalInt}"><f>SUBTOTAL(103,${range})</f><v>${rows.length}</v></c>`
      return cell(ref, i === 0 ? totalLabel : '', S.totalLabel)
    }).join('')}</row>`)
  }

  const filterRef = `A${headRow}:${last}${Math.max(lastData, headRow)}`
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${last}${lastData + (hasTotals ? 1 : 0)}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="110" zoomScaleNormal="110"><pane ySplit="${headRow}" topLeftCell="A${firstData}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${firstData}" sqref="A${firstData}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${columns.map((col, i) => `<col min="${i + 1}" max="${i + 1}" width="${col.width ?? 16}" customWidth="1"/>`).join('')}</cols>
<sheetData>${xml.join('')}</sheetData>
${rows.length ? `<autoFilter ref="${filterRef}"/>` : ''}
<mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
<headerFooter><oddFooter>&amp;L${esc(title)}&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter>
</worksheet>`

  const safeSheet = esc(String(sheetName).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets>
${rows.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${safeSheet}'!$A$${headRow}:$${last}$${lastData}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${safeSheet}'!$${headRow}:$${headRow}</definedName></definedNames>` : ''}
</workbook>`

  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', workbook],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/styles.xml', STYLES],
  ])
}
