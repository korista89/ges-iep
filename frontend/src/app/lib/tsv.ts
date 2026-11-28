export function parseTsv(text: string): string[][] | null {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closedQuote = false
  const source = text.replace(/\r\n?/g, '\n') + '\n'

  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"'
        index++
      } else if (char === '"') {
        quoted = false
        closedQuote = true
      } else {
        cell += char
      }
    } else if (char === '\t' || char === '\n') {
      row.push(cell.trim())
      cell = ''
      closedQuote = false
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (closedQuote) {
      return null
    } else if (char === '"' && cell === '') {
      quoted = true
    } else {
      cell += char
    }
  }

  return quoted ? null : rows
}
