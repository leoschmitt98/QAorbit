const QUERY_TYPES = ['SELECT', 'UPDATE', 'INSERT', 'DELETE']
const NUMERIC_TYPES = ['bigint', 'int', 'smallint', 'tinyint', 'decimal', 'numeric', 'float', 'real', 'money', 'smallmoney']
const TEXT_TYPES = ['char', 'nchar', 'varchar', 'nvarchar', 'text', 'ntext']
const DATE_TYPES = ['date', 'datetime', 'datetime2', 'smalldatetime', 'datetimeoffset', 'time']
const BIT_TYPES = ['bit', 'boolean', 'bool']

function cleanIdentifier(value = '') {
  return value.replace(/[\[\]"`]/g, '').split('.').pop()?.trim() || ''
}

function normalizeType(value = '') {
  return String(value).toLowerCase().replace(/\(.*/, '').trim()
}

function metricNumber(value) {
  const number = Number(String(value ?? '').replace(',', '.').trim())
  return Number.isFinite(number) && number >= 0 ? number : 0
}

function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, ' ')
}

export function splitSqlStatements(rawSql = '') {
  const text = stripComments(String(rawSql)).replace(/\r\n/g, '\n').trim()
  if (!text) return []

  const statements = []
  let current = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    const next = text[index + 1]
    current += character

    if (character === "'" && quoted && next === "'") {
      current += next
      index += 1
      continue
    }
    if (character === "'") quoted = !quoted

    if (character === ';' && !quoted) {
      const statement = current.trim()
      if (statement.replace(/;/g, '').trim()) statements.push(statement)
      current = ''
    }
  }

  if (current.trim()) statements.push(current.trim())
  return statements
}

export function normalizeSql(rawSql = '') {
  return stripComments(String(rawSql))
    .replace(/N?'(?:''|[^'])*'/gi, '?')
    .replace(/\b\d+(?:\.\d+)?\b/g, '?')
    .replace(/\s+/g, ' ')
    .replace(/\s*([(),=<>])\s*/g, '$1')
    .replace(/;$/, '')
    .trim()
    .toLowerCase()
}

export function parseMetricsText(rawMetrics = '') {
  return String(rawMetrics)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^query\s*\|\s*duration/i.test(line))
    .map((line) => {
      const parts = line.split('|').map((part) => part.trim())
      if (parts.length < 5) return null
      const metricParts = parts.slice(-4)
      return {
        query: parts.slice(0, -4).join(' | ').trim(),
        durationMs: metricNumber(metricParts[0]),
        cpuMs: metricNumber(metricParts[1]),
        reads: metricNumber(metricParts[2]),
        writes: metricNumber(metricParts[3]),
      }
    })
    .filter(Boolean)
}

function extractQueryType(sql) {
  const match = sql.match(/\b(SELECT|UPDATE|INSERT|DELETE)\b/i)
  return match ? match[1].toUpperCase() : 'UNKNOWN'
}

function extractObjects(sql) {
  const objects = []
  const pattern = /\b(?:FROM|JOIN|UPDATE|INSERT\s+INTO|DELETE\s+FROM)\s+([A-Za-z0-9_[\]."`]+)/gi
  let match
  while ((match = pattern.exec(sql))) {
    const name = cleanIdentifier(match[1])
    if (name && !objects.some((object) => object.toLowerCase() === name.toLowerCase())) objects.push(name)
  }
  return objects
}

function extractAliases(sql) {
  const aliases = new Map()
  const pattern = /\b(?:FROM|JOIN|UPDATE|INSERT\s+INTO)\s+([A-Za-z0-9_[\]."`]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi
  const reserved = new Set(['where', 'join', 'left', 'right', 'inner', 'outer', 'full', 'cross', 'on', 'set', 'values', 'order', 'group'])
  let match
  while ((match = pattern.exec(sql))) {
    const table = cleanIdentifier(match[1])
    const alias = String(match[2] || '').toLowerCase()
    if (alias && !reserved.has(alias)) aliases.set(alias, table)
    aliases.set(table.toLowerCase(), table)
  }
  return aliases
}

function extractComparisons(sql) {
  const comparisons = []
  const pattern = /([A-Za-z_][A-Za-z0-9_]*(?:\s*\.\s*[A-Za-z_][A-Za-z0-9_]*)?)\s*(=|<>|!=|>=|<=|>|<|LIKE)\s*(N?'(?:''|[^'])*'|-?\d+(?:\.\d+)?|true|false|null|[A-Za-z_][A-Za-z0-9_.-]*)/gi
  let match
  while ((match = pattern.exec(sql))) {
    const fieldParts = match[1].replace(/\s/g, '').split('.')
    comparisons.push({
      qualifier: fieldParts.length > 1 ? cleanIdentifier(fieldParts[0]) : '',
      fieldName: cleanIdentifier(fieldParts.at(-1)),
      operator: match[2].toUpperCase(),
      value: match[3],
      quoted: /^N?'/i.test(match[3]),
    })
  }
  return comparisons
}

function buildSchemaIndex(columns = []) {
  const byTableAndColumn = new Map()
  const byColumn = new Map()
  for (const column of columns) {
    const tableName = String(column.tableName || '').toLowerCase()
    const columnName = String(column.name || '').toLowerCase()
    const entry = { ...column, normalizedType: normalizeType(column.dataType) }
    byTableAndColumn.set(`${tableName}.${columnName}`, entry)
    if (!byColumn.has(columnName)) byColumn.set(columnName, [])
    byColumn.get(columnName).push(entry)
  }
  return { byTableAndColumn, byColumn }
}

function findColumn(comparison, aliases, objects, schemaIndex) {
  const qualifierTable = comparison.qualifier ? aliases.get(comparison.qualifier.toLowerCase()) : ''
  if (qualifierTable) {
    const exact = schemaIndex.byTableAndColumn.get(`${qualifierTable.toLowerCase()}.${comparison.fieldName.toLowerCase()}`)
    if (exact) return exact
  }

  for (const objectName of objects) {
    const exact = schemaIndex.byTableAndColumn.get(`${objectName.toLowerCase()}.${comparison.fieldName.toLowerCase()}`)
    if (exact) return exact
  }

  const candidates = schemaIndex.byColumn.get(comparison.fieldName.toLowerCase()) || []
  return candidates.length === 1 ? candidates[0] : null
}

function finding(type, severity, comparison, expectedType, message, suggestion) {
  return {
    findingType: type,
    severity,
    fieldName: comparison.fieldName,
    expectedType,
    detectedValue: comparison.value,
    message,
    suggestion,
  }
}

function analyzeComparison(comparison, column) {
  if (!column) return []
  const type = column.normalizedType
  const value = comparison.value.replace(/^N?'/i, '').replace(/'$/, '')
  const findings = []

  if (NUMERIC_TYPES.includes(type) && comparison.quoted && /^-?\d+(?:\.\d+)?$/.test(value)) {
    findings.push(finding(
      'numeric_as_text',
      'warning',
      comparison,
      column.dataType,
      `${comparison.fieldName} e numerico, mas foi comparado com valor entre aspas.`,
      'Remova as aspas do valor numerico para evitar conversao implicita.',
    ))
  }

  if (TEXT_TYPES.includes(type) && !comparison.quoted && !/^(null)$/i.test(value) && !/^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_]/.test(value)) {
    findings.push(finding(
      'text_without_quotes',
      'critical',
      comparison,
      column.dataType,
      `${comparison.fieldName} e textual, mas o valor nao esta entre aspas.`,
      'Use aspas simples para literais textuais.',
    ))
  }

  if (DATE_TYPES.includes(type)) {
    const ambiguousDate = comparison.quoted && (
      /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(value)
      || /^\d{1,2}-\d{1,2}-\d{2,4}$/.test(value)
    )
    if (ambiguousDate) {
      findings.push(finding(
        'ambiguous_date',
        'warning',
        comparison,
        column.dataType,
        `${comparison.fieldName} usa uma data em formato dependente de idioma.`,
        'Prefira o formato ISO 8601, como 2026-06-12.',
      ))
    }
  }

  if (BIT_TYPES.includes(type) && comparison.quoted) {
    findings.push(finding(
      'bit_as_text',
      'critical',
      comparison,
      column.dataType,
      `${comparison.fieldName} e BIT, mas foi comparado com texto.`,
      'Use 0 ou 1 sem aspas para colunas BIT.',
    ))
  }

  if (comparison.operator === 'LIKE' && !TEXT_TYPES.includes(type)) {
    findings.push(finding(
      'like_on_non_text',
      'warning',
      comparison,
      column.dataType,
      `LIKE foi usado em ${comparison.fieldName}, que nao e um campo textual.`,
      'Use um operador compativel com o tipo ou converta conscientemente.',
    ))
  }

  return findings
}

export function classifyRisk(metrics, queryType, findings = []) {
  const criticalMetric = metrics.durationMs > 1000 || metrics.reads > 25000 || metrics.cpuMs > 1000
  const warningMetric = metrics.reads > 10000 || metrics.cpuMs > 500
  const readOnlyWrite = queryType === 'SELECT' && metrics.writes > 0
  const criticalFinding = findings.some((item) => item.severity === 'critical')

  if (criticalMetric || criticalFinding) return 'critical'
  if (warningMetric || readOnlyWrite || findings.length > 0) return 'attention'
  return 'low'
}

function metricsForStatement(statement, index, metrics) {
  const normalizedStatement = normalizeSql(statement)
  const exact = metrics.find((metric) => metric.query && normalizeSql(metric.query) === normalizedStatement)
  return exact || metrics[index] || { durationMs: 0, cpuMs: 0, reads: 0, writes: 0 }
}

export function analyzeSqlCapture({ rawSql = '', rawMetrics = '', schemaColumns = [] } = {}) {
  const statements = splitSqlStatements(rawSql)
  const metrics = parseMetricsText(rawMetrics)
  const schemaIndex = buildSchemaIndex(schemaColumns)

  return statements.map((statement, index) => {
    const queryType = extractQueryType(statement)
    const objects = extractObjects(statement)
    const aliases = extractAliases(statement)
    const queryMetrics = metricsForStatement(statement, index, metrics)
    const findings = extractComparisons(statement).flatMap((comparison) => {
      const column = findColumn(comparison, aliases, objects, schemaIndex)
      return analyzeComparison(comparison, column)
    })

    if (queryType === 'SELECT' && queryMetrics.writes > 0) {
      findings.push({
        findingType: 'writes_on_select',
        severity: 'warning',
        fieldName: '',
        expectedType: '',
        detectedValue: String(queryMetrics.writes),
        message: 'A captura registrou writes em uma consulta classificada como SELECT.',
        suggestion: 'Revise triggers, tabelas temporarias ou efeitos colaterais da captura.',
      })
    }

    return {
      rawSql: statement,
      normalizedSql: normalizeSql(statement),
      queryType: QUERY_TYPES.includes(queryType) ? queryType : 'UNKNOWN',
      mainObjectName: objects[0] || '',
      objectNames: objects,
      durationMs: queryMetrics.durationMs,
      cpuMs: queryMetrics.cpuMs,
      reads: queryMetrics.reads,
      writes: queryMetrics.writes,
      riskLevel: classifyRisk(queryMetrics, queryType, findings),
      findings,
    }
  })
}

function percentDiff(base, compared) {
  if (base === 0) return compared === 0 ? 0 : 100
  return Number((((compared - base) / base) * 100).toFixed(2))
}

export function compareSqlQueries(masterQueries = [], hotfixQueries = []) {
  const available = [...hotfixQueries]
  return masterQueries.map((master) => {
    const exactIndex = available.findIndex((query) => query.normalizedSql === master.normalizedSql)
    const objectIndex = available.findIndex((query) => (
      query.queryType === master.queryType
      && query.mainObjectName
      && query.mainObjectName.toLowerCase() === String(master.mainObjectName).toLowerCase()
    ))
    const matchIndex = exactIndex >= 0 ? exactIndex : objectIndex
    if (matchIndex < 0) return null

    const [hotfix] = available.splice(matchIndex, 1)
    const durationDiffPercent = percentDiff(master.durationMs, hotfix.durationMs)
    const readsDiffPercent = percentDiff(master.reads, hotfix.reads)
    const cpuDiffPercent = percentDiff(master.cpuMs, hotfix.cpuMs)
    const average = (durationDiffPercent + readsDiffPercent + cpuDiffPercent) / 3
    const status = average < -5 ? 'improved' : average > 5 ? 'worsened' : 'equal'

    return {
      masterQueryId: master.id,
      hotfixQueryId: hotfix.id,
      normalizedSql: master.normalizedSql,
      mainObjectName: master.mainObjectName || hotfix.mainObjectName,
      masterDurationMs: master.durationMs,
      hotfixDurationMs: hotfix.durationMs,
      masterReads: master.reads,
      hotfixReads: hotfix.reads,
      masterCpuMs: master.cpuMs,
      hotfixCpuMs: hotfix.cpuMs,
      durationDiffPercent,
      readsDiffPercent,
      cpuDiffPercent,
      status,
    }
  }).filter(Boolean)
}
