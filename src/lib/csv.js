// Minimal RFC 4180 parser — handles quoted fields (commas/newlines inside
// quotes, "" as an escaped quote) and a leading UTF-8 BOM, which is what
// Paragraph's own CSV export actually needs (plain `split(',')` breaks on
// any quoted name containing a comma).
export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text

  for (let i = 0; i < input.length; i++) {
    const char = input[i]
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }
    if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else {
      field += char
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }

  if (!rows.length) return []
  const [header, ...dataRows] = rows
  return dataRows.map((cells) => Object.fromEntries(header.map((key, i) => [key, cells[i] ?? ''])))
}
