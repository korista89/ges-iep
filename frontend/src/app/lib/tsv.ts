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

export function reviewPastedPlans(text: string, names: string[], keys: string[], enrolled?: string[]) {
  const cells = parseTsv(text)
  if (!cells) throw new Error('큰따옴표로 묶인 셀을 확인한 뒤 시트에서 다시 복사하세요.')
  if (!cells.length) return []
  let indices = keys.map((_, i) => i)
  if (cells[0].includes('학생코드')) {
    const header = cells.shift()!
    if (header.some(label => /^(?:학생\s*)?(?:이름|성명)$/.test(label))) {
      throw new Error('이름 열을 지운 뒤 다시 붙여넣으세요.')
    }
    indices = names.map(label => header.indexOf(label))
    if (indices[1] < 0) indices[1] = header.findIndex(name => ['과목', '영역'].includes(name))
  }
  if (indices[0] < 0 || indices[1] < 0 || !cells.length || cells.length > 100) {
    throw new Error('학생코드와 과목이 있는 데이터 1~100행을 붙여넣으세요.')
  }
  const seen = new Set<string>()
  return cells.map((parts, index) => {
    const code = parts[indices[0]]
    const subject = parts[indices[1]]
    const line = `데이터 ${index + 1}행`
    if (!/^[0-9]{4}$/.test(code) || !subject) throw new Error(line + '의 네 자리 코드와 과목을 확인하세요.')
    if (parts.some((v, i) => v && (!indices.includes(i) || /(?:이름|성명)[:：]|[가-힣]{2,4}\s*(?:학생|교사|보호자)(?:은|는|이|가|의)/.test(v)))) {
      throw new Error(line + '에 이름이나 추가 열이 있는지 확인하세요.')
    }
    if (enrolled && !enrolled.includes(code)) throw new Error(line + '의 학생코드가 현재 학급 명단에 없습니다.')
    const key = JSON.stringify([code, subject])
    if (seen.has(key)) throw new Error(line + '의 학생코드와 과목이 앞 행과 중복됩니다.')
    seen.add(key)
    const values = Object.fromEntries(keys.flatMap((field, i) =>
      indices[i] < 0 || parts[indices[i]] === undefined ? [] : [[field, parts[indices[i]]]]))
    return { code, subject, values }
  })
}
