/** Reads a spreadsheet file (CSV). Understands commas or semicolons, quotes and line breaks in quotes. */
export function parseCsv(content: string): { table: string[][]; problem?: undefined } | { table?: undefined; problem: string } {
  const input = content.replace(/^\ufeff/, '')
  const firstLine = input.split(/\r?\n/, 1)[0]
  const separator = firstLine.split(';').length > firstLine.split(',').length ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  let line = 1
  let quoteLine = 0
  const endCell = () => {
    row.push(cell.trim())
    cell = ''
  }
  const endRow = () => {
    endCell()
    rows.push(row)
    row = []
  }

  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (c === '\n') line++
    if (inQuotes) {
      if (c !== '"') cell += c
      else if (input[i + 1] === '"') cell += input[i++]
      else inQuotes = false
    } else if (c === '"' && cell.trim() === '') {
      cell = ''
      inQuotes = true
      quoteLine = line
    } else if (c === separator) endCell()
    else if (c === '\n') endRow()
    else if (c !== '\r') cell += c
  }
  // Everything after it would silently become part of one cell.
  if (inQuotes) return { problem: `Line ${quoteLine} has a " that is never closed. Please correct the file.` }
  if (cell || row.length > 0) endRow()
  return { table: rows }
}

/** Excel would run a cell that starts like a formula, so those get a ' in front. */
function writeCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",;\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function writeCsv(rows: string[][]): string {
  // The first character tells Excel that the file is UTF-8.
  return '\ufeff' + rows.map((row) => row.map(writeCell).join(',') + '\r\n').join('')
}
