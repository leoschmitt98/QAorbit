import { Router } from 'express'
import {
  assertAllowedTargetUrl,
  maskSensitiveText,
  parseHeadersInput,
  sanitizeUrlForLogs,
} from '../lib/technical-targets.js'

const router = Router()

function nowMs() {
  return Date.now()
}

function normalizeHeaders(headers) {
  const normalized = {}

  for (const [key, value] of headers.entries()) {
    normalized[key.toLowerCase()] = value
  }

  return normalized
}

function buildFinding({
  severity,
  title,
  evidence,
  recommendation,
  impact,
  qaExplanation,
  practicalPriority,
  riskType,
  likelyLayers,
  investigateFirst,
}) {
  return {
    severity,
    title,
    evidence,
    recommendation,
    impact,
    qaExplanation,
    practicalPriority,
    riskType,
    likelyLayers,
    investigateFirst,
  }
}

function summarizeFindings(findings) {
  return findings.reduce(
    (acc, finding) => {
      acc[finding.severity] += 1
      return acc
    },
    { low: 0, medium: 0, high: 0 },
  )
}

function bodyPreview(text) {
  const sanitized = maskSensitiveText(String(text || ''))
  return sanitized.length > 3000 ? `${sanitized.slice(0, 3000)}\n...[truncado]` : sanitized
}

function buildOverview(findings) {
  const severityWeight = { high: 3, medium: 2, low: 1 }
  const sorted = [...findings].sort((left, right) => severityWeight[right.severity] - severityWeight[left.severity])
  const topPriorities = sorted
    .filter((finding) => finding.practicalPriority === 'corrigir primeiro' || finding.severity === 'medium')
    .slice(0, 3)
    .map((finding) => finding.title)
  const likelyOwners = Array.from(new Set(sorted.flatMap((finding) => finding.likelyLayers))).slice(0, 5)

  const qaFriendlySummary = !findings.length
    ? 'Nenhum sinal forte apareceu nesse baseline passivo. Ainda assim, vale repetir a checagem em login, telas autenticadas e APIs criticas.'
    : topPriorities.length
      ? `Os pontos que mais merecem atencao agora sao: ${topPriorities.join(', ')}. O padrao geral sugere revisar configuracao de entrega, proxy e endurecimento da aplicacao.`
      : 'Os achados encontrados parecem mais de endurecimento basico do ambiente do que de falha exploravel imediata.'

  return {
    topPriorities,
    likelyOwners,
    qaFriendlySummary,
  }
}

async function fetchWithTrace(url, options, trace) {
  const target = typeof url === 'string' ? url : url.toString()
  trace.checkedUrls.push(target)
  trace.requestCount += 1
  return fetch(url, options)
}

function inspectSecurityHeaders(headersMap) {
  const findings = []

  if (!headersMap['content-security-policy']) {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'CSP ausente',
        evidence: 'A resposta nao retornou Content-Security-Policy.',
        recommendation: 'Avaliar uma CSP minima para reduzir risco de XSS e carga de conteudo indevido.',
        impact: 'Sem CSP, qualquer falha de XSS tende a ter impacto maior porque o navegador aceita carregar scripts e origens sem uma politica clara.',
        qaExplanation: 'Pense na CSP como uma lista de permissoes do navegador. Quando ela nao existe, a pagina fica mais exposta caso algum campo, HTML dinamico ou script seja manipulado de forma indevida.',
        practicalPriority: 'corrigir primeiro',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'frontend', 'infraestrutura'],
        investigateFirst: ['configuracao do nginx ou reverse proxy', 'index.html e build do frontend', 'scripts de deploy do ambiente'],
      }),
    )
  }

  if (!headersMap['x-frame-options']) {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'X-Frame-Options ausente',
        evidence: 'Nao foi encontrado X-Frame-Options.',
        recommendation: 'Definir SAMEORIGIN ou politica equivalente via CSP frame-ancestors.',
        impact: 'A aplicacao pode ficar exposta a clickjacking se algum atacante conseguir embuti-la em um iframe e induzir cliques do usuario.',
        qaExplanation: 'Clickjacking acontece quando uma tela legitima e aberta dentro de outra pagina invisivel ou disfarçada para roubar cliques. Esse header ajuda a bloquear esse tipo de abuso.',
        practicalPriority: 'corrigir primeiro',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura', 'frontend'],
        investigateFirst: ['headers do servidor web', 'politica CSP frame-ancestors', 'regras de entrega das paginas HTML'],
      }),
    )
  }

  if (!headersMap['x-content-type-options']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'X-Content-Type-Options ausente',
        evidence: 'Nao foi encontrado X-Content-Type-Options.',
        recommendation: 'Adicionar nosniff para evitar MIME sniffing.',
        impact: 'O navegador ganha mais liberdade para adivinhar tipo de conteudo, o que nao e desejavel em um ambiente endurecido.',
        qaExplanation: 'Esse ajuste reduz ambiguidades do navegador. Nao costuma ser o problema principal sozinho, mas ajuda a diminuir superficie de risco.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura'],
        investigateFirst: ['bloco padrao de security headers no servidor web', 'templates de configuracao compartilhada do ambiente'],
      }),
    )
  }

  if (!headersMap['strict-transport-security']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'HSTS ausente',
        evidence: 'Nao foi encontrado Strict-Transport-Security.',
        recommendation: 'Adicionar HSTS para dominios HTTPS controlados.',
        impact: 'Sem HSTS, o navegador nao fica instruido a insistir em HTTPS nas proximas visitas ao dominio.',
        qaExplanation: 'HSTS e uma memoria de seguranca do navegador dizendo que aquele dominio deve usar HTTPS. E uma protecao complementar importante, mas normalmente depende da estrategia de dominio e ambiente.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura'],
        investigateFirst: ['configuracao HTTPS do servidor', 'politica de dominios do ambiente HML', 'regras globais de headers'],
      }),
    )
  }

  if (!headersMap['referrer-policy']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Referrer-Policy ausente',
        evidence: 'Nao foi encontrado Referrer-Policy.',
        recommendation: 'Definir politica de referer mais restritiva.',
        impact: 'Pode haver compartilhamento excessivo de URL de origem em navegacoes e requests subsequentes.',
        qaExplanation: 'Esse ajuste controla quanto da URL anterior o navegador pode enviar para outro destino. E mais uma camada de privacidade e endurecimento.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura', 'frontend'],
        investigateFirst: ['security headers padrao', 'configuracao do gateway', 'politicas globais de frontend se existirem'],
      }),
    )
  }

  if (!headersMap['permissions-policy']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Permissions-Policy ausente',
        evidence: 'Nao foi encontrado Permissions-Policy.',
        recommendation: 'Definir uma politica minima para recursos sensiveis como camera, microfone e geolocalizacao.',
        impact: 'Sem essa politica, o navegador fica com menos restricoes explicitas para recursos sensiveis suportados pela aplicacao.',
        qaExplanation: 'Esse header nao costuma quebrar a aplicacao, mas ajuda a limitar capacidades do navegador que talvez a tela nem precise usar.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura', 'frontend'],
        investigateFirst: ['headers globais do servidor', 'necessidade real de camera/microfone/geolocalizacao no modulo', 'politicas de seguranca do frontend'],
      }),
    )
  }

  if (!headersMap['cross-origin-opener-policy']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Cross-Origin-Opener-Policy ausente',
        evidence: 'Nao foi encontrado Cross-Origin-Opener-Policy.',
        recommendation: 'Avaliar COOP para reduzir risco de interacao indesejada entre janelas de origens diferentes.',
        impact: 'Esse header ajuda a isolar melhor a janela da aplicacao em cenarios cross-origin.',
        qaExplanation: 'Nao e algo que o QA veja no fluxo funcional, mas faz parte do endurecimento moderno do navegador.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura', 'frontend'],
        investigateFirst: ['headers globais do servidor', 'necessidade de integracoes cross-window', 'configuracao do frontend para isolamento'],
      }),
    )
  }

  if (!headersMap['cross-origin-resource-policy']) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Cross-Origin-Resource-Policy ausente',
        evidence: 'Nao foi encontrado Cross-Origin-Resource-Policy.',
        recommendation: 'Avaliar CORP para recursos que nao deveriam ser carregados por origens externas.',
        impact: 'Ajuda a proteger recursos da aplicacao contra consumo por outras origens em alguns cenarios.',
        qaExplanation: 'E mais uma camada de isolamento do navegador. Nem sempre e obrigatoria, mas vale revisar para aplicativos mais sensiveis.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura', 'frontend'],
        investigateFirst: ['regras globais de headers', 'assets estaticos do frontend', 'integracoes externas que dependem de recursos cross-origin'],
      }),
    )
  }

  if (headersMap.server) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Header Server exposto',
        evidence: `O servidor respondeu com identificacao: ${headersMap.server}`,
        recommendation: 'Avaliar se vale reduzir ou ocultar identificacao detalhada do servidor na borda.',
        impact: 'Nao e uma falha exploravel sozinha, mas entrega pistas de infraestrutura que podem ajudar enumeracao tecnica.',
        qaExplanation: 'Esse tipo de header ajuda a entender em que stack a aplicacao roda. Sozinho e um risco baixo, mas faz parte do endurecimento.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['proxy', 'infraestrutura'],
        investigateFirst: ['configuracao do nginx', 'templates do reverse proxy', 'politicas de headers da borda'],
      }),
    )
  }

  if (headersMap['access-control-allow-origin'] === '*') {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'CORS muito aberto',
        evidence: 'Access-Control-Allow-Origin retornou "*".',
        recommendation: 'Revisar se o wildcard e realmente necessario no ambiente analisado.',
        impact: 'Dependendo do endpoint, isso pode facilitar consumo indevido por origens nao previstas.',
        qaExplanation: 'CORS define quem pode conversar com a aplicacao pelo navegador. O coringa nem sempre e um problema, mas precisa bater com o contrato real do sistema.',
        practicalPriority: 'recomendado',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['backend', 'proxy', 'infraestrutura'],
        investigateFirst: ['middleware de CORS', 'gateway ou reverse proxy', 'rotas de API publicas'],
      }),
    )
  }

  const setCookie = headersMap['set-cookie'] || ''
  if (setCookie && !/httponly/i.test(setCookie)) {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'Cookie sem HttpOnly aparente',
        evidence: 'O header Set-Cookie nao parece conter HttpOnly.',
        recommendation: 'Revisar flags de cookies de sessao.',
        impact: 'Cookies acessiveis por JavaScript aumentam impacto potencial de XSS e vazamento de sessao.',
        qaExplanation: 'Quando um cookie critico nao tem HttpOnly, scripts da pagina podem le-lo. Isso nao cria o XSS, mas piora muito o estrago se o XSS existir.',
        practicalPriority: 'corrigir primeiro',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['backend', 'proxy', 'infraestrutura'],
        investigateFirst: ['criacao de cookies de sessao', 'middleware de autenticacao', 'regras do proxy que reescrevem cookies'],
      }),
    )
  }

  if (setCookie && !/secure/i.test(setCookie)) {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'Cookie sem Secure aparente',
        evidence: 'O header Set-Cookie nao parece conter Secure.',
        recommendation: 'Adicionar flag Secure em ambientes HTTPS.',
        impact: 'Cookies sem Secure podem circular em cenarios indevidos se o dominio aceitar trafego sem TLS.',
        qaExplanation: 'A flag Secure diz ao navegador para enviar o cookie so em HTTPS. Em aplicacoes web autenticadas, isso costuma ser esperado.',
        practicalPriority: 'recomendado',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['backend', 'proxy', 'infraestrutura'],
        investigateFirst: ['geracao do cookie no backend', 'configuracao do proxy HTTPS', 'variaveis de ambiente de sessao'],
      }),
    )
  }

  return findings
}

function inspectBodyPreview(preview) {
  const findings = []
  const normalized = String(preview || '').toLowerCase()

  if (/exception|stack trace|traceback|sql syntax|ora-\d+|syntax error/.test(normalized)) {
    findings.push(
      buildFinding({
        severity: 'high',
        title: 'Resposta expoe detalhes de erro',
        evidence: 'A resposta aparenta conter stack trace, erro de SQL ou detalhes internos.',
        recommendation: 'Ocultar detalhes tecnicos da resposta e revisar tratamento global de erros.',
        impact: 'Esse tipo de retorno pode entregar pistas muito valiosas para quem esta tentando entender framework, banco, rotas internas ou pontos de falha.',
        qaExplanation: 'Quando a aplicacao mostra erro tecnico demais, ela facilita a investigacao de um atacante e tambem expande o impacto de bugs simples.',
        practicalPriority: 'corrigir primeiro',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['backend', 'frontend', 'proxy'],
        investigateFirst: ['tratamento global de erro no backend', 'pagina de fallback do frontend', 'paginas 500 ou stack traces em ambiente HML'],
      }),
    )
  }

  if (/password|senha|authorization|bearer\s+[a-z0-9\-_.=+/]+/i.test(preview)) {
    findings.push(
      buildFinding({
        severity: 'high',
        title: 'Resposta aparenta expor dado sensivel',
        evidence: 'Foram encontrados termos sensiveis no corpo da resposta analisada.',
        recommendation: 'Revisar serializacao, logs e payloads retornados ao cliente.',
        impact: 'Dados sensiveis no body podem gerar vazamento direto ou servir como material para abuso de sessao e autenticacao.',
        qaExplanation: 'Mesmo quando a exposicao acontece em HML, ela costuma indicar que a aplicacao esta serializando ou logando informacao demais.',
        practicalPriority: 'corrigir primeiro',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['backend', 'frontend'],
        investigateFirst: ['serializacao de respostas', 'logs enviados ao cliente', 'componentes que exibem erro bruto ou payload completo'],
      }),
    )
  }

  if (/sourceMappingURL=|\.map\b/.test(preview)) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Referencia a source map no body',
        evidence: 'O preview do body aparenta mencionar source maps ou arquivos .map.',
        recommendation: 'Confirmar se source maps de producao/HML nao estao expostos sem necessidade.',
        impact: 'Source maps podem facilitar leitura de codigo cliente e entendimento de componentes internos.',
        qaExplanation: 'Isso nao cria a vulnerabilidade por si so, mas pode facilitar bastante a investigacao de quem esta estudando a aplicacao.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['frontend', 'infraestrutura'],
        investigateFirst: ['configuracao do bundler', 'artefatos publicados na pasta dist', 'regras de deploy para arquivos .map'],
      }),
    )
  }

  return findings
}

function inspectHtmlDocument(bodyText, parsedUrl) {
  const findings = []

  if (/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(bodyText)) {
    findings.push(
      buildFinding({
        severity: 'low',
        title: 'Script inline no HTML inicial',
        evidence: 'Foi encontrado ao menos um bloco de script inline no HTML inicial.',
        recommendation: 'Revisar se o script inline e realmente necessario e, se possivel, movelo para bundle externo para facilitar CSP mais restritiva.',
        impact: 'Scripts inline deixam a aplicacao mais dependente de excecoes na CSP e podem ampliar superficie para XSS quando mal controlados.',
        qaExplanation: 'Script inline nao significa vulnerabilidade sozinho, mas dificulta bastante aplicar uma CSP forte no frontend.',
        practicalPriority: 'monitorar',
        riskType: 'hardening',
        likelyLayers: ['frontend'],
        investigateFirst: ['index.html', 'template do frontend', 'bundler e plugins que injetam scripts inline'],
      }),
    )
  }

  const externalResourceMatches = Array.from(
    bodyText.matchAll(/<(?:script|link|img)[^>]+(?:src|href)=["']([^"']+)["']/gi),
  )
    .map((match) => match[1])
    .filter(Boolean)

  const thirdPartyResources = externalResourceMatches.filter((resource) => {
    if (/^(data:|blob:|javascript:)/i.test(resource)) return false
    try {
      const normalized = new URL(resource, parsedUrl.origin)
      return normalized.origin !== parsedUrl.origin
    } catch {
      return false
    }
  })

  if (thirdPartyResources.length) {
    findings.push(
      buildFinding({
        severity: 'medium',
        title: 'Dependencias externas no HTML inicial',
        evidence: `Foram encontradas referencias a recursos fora da origem principal: ${thirdPartyResources.slice(0, 5).join(', ')}`,
        recommendation: 'Confirmar se as dependencias externas sao esperadas e se estao cobertas por politica de seguranca e monitoramento adequados.',
        impact: 'Recursos externos ampliam superficie de cadeia de suprimentos e devem ser revisados com cuidado em CSP e deploy.',
        qaExplanation: 'Nem toda dependencia externa e ruim, mas cada origem adicional e mais uma peca que precisa ser confiavel e controlada.',
        practicalPriority: 'recomendado',
        riskType: 'possivel vulnerabilidade',
        likelyLayers: ['frontend', 'infraestrutura'],
        investigateFirst: ['index.html', 'componentes que carregam recursos externos', 'politicas CSP e inventario de terceiros'],
      }),
    )
  }

  return findings
}

function buildSecurityPrompt(input, findings, snapshot, overview) {
  return [
    'Voce e um engenheiro senior revisando um Security Smoke inicial.',
    'Analise os achados abaixo e diga quais riscos parecem mais relevantes, onde procurar no codigo e quais proximos testes fariam sentido.',
    '',
    `Projeto: ${input.projectName || '-'}`,
    `Modulo: ${input.moduleName || '-'}`,
    `Ambiente: ${input.environment || '-'}`,
    `Nome da analise: ${input.name || '-'}`,
    `URL alvo: ${sanitizeUrlForLogs(input.url)}`,
    '',
    'Resumo amigavel',
    `- Visao geral: ${overview.qaFriendlySummary}`,
    `- Prioridades principais: ${overview.topPriorities.join(', ') || '-'}`,
    `- Camadas mais provaveis: ${overview.likelyOwners.join(', ') || '-'}`,
    '',
    'Achados',
    findings.length
      ? findings
          .map((finding, index) =>
            [
              `${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`,
              `   - Prioridade pratica: ${finding.practicalPriority}`,
              `   - Tipo: ${finding.riskType}`,
              `   - Evidencia: ${finding.evidence}`,
              `   - Impacto: ${finding.impact}`,
              `   - Explicacao para QA: ${finding.qaExplanation}`,
              `   - Camadas provaveis: ${finding.likelyLayers.join(', ')}`,
              `   - Onde investigar primeiro: ${finding.investigateFirst.join('; ')}`,
              `   - Recomendacao: ${finding.recommendation}`,
            ].join('\n'),
          )
          .join('\n')
      : '- Nenhum achado relevante no baseline passivo.',
    '',
    'Snapshot da resposta',
    `- Status: ${snapshot.status}`,
    `- Headers principais: ${JSON.stringify(snapshot.headers, null, 2)}`,
    `- Preview do body: ${snapshot.bodyPreview || '-'}`,
    '',
    'Quero que voce:',
    '1. Diga quais achados merecem prioridade.',
    '2. Diga se o risco parece configuracao, frontend, backend, proxy ou infraestrutura.',
    '3. Sugira quais arquivos ou camadas revisar primeiro.',
    '4. Sugira proximos testes manuais ou automatizados de seguranca, sem ser destrutivo.',
    '5. Explique de forma didatica para um QA sem muita experiencia em seguranca.',
  ].join('\n')
}

router.post('/run', async (req, res) => {
  try {
    const startedAtMs = nowMs()
    const trace = { requestCount: 0, checkedUrls: [] }
    const parsedUrl = assertAllowedTargetUrl(req.body?.url)
    const headers = parseHeadersInput(req.body?.headers)

    const response = await fetchWithTrace(
      parsedUrl,
      {
      method: 'GET',
      headers,
      redirect: 'follow',
      },
      trace,
    )

    const bodyText = await response.text().catch(() => '')
    const headersMap = normalizeHeaders(response.headers)
    const preview = bodyPreview(bodyText)
    const findings = [
      ...(parsedUrl.protocol !== 'https:'
        ? [
            buildFinding({
              severity: 'medium',
              title: 'URL sem HTTPS',
              evidence: 'A URL alvo utiliza HTTP sem TLS.',
              recommendation: 'Priorizar HTTPS para trafego autenticado ou sensivel.',
              impact: 'Sem HTTPS, trafego e credenciais podem ficar mais expostos a interceptacao em redes nao confiaveis.',
              qaExplanation: 'HTTPS protege a comunicacao entre navegador e servidor. Sem ele, qualquer autenticacao ou dado sensivel merece preocupacao extra.',
              practicalPriority: 'corrigir primeiro',
              riskType: 'possivel vulnerabilidade',
              likelyLayers: ['infraestrutura', 'proxy'],
              investigateFirst: ['terminacao TLS', 'redirect HTTP para HTTPS', 'configuracao do dominio e balanceador'],
            }),
          ]
        : []),
      ...inspectSecurityHeaders(headersMap),
      ...inspectBodyPreview(preview),
      ...inspectHtmlDocument(bodyText, parsedUrl),
    ]

    const robotsUrl = new URL('/robots.txt', parsedUrl.origin)
    const securityTxtUrl = new URL('/.well-known/security.txt', parsedUrl.origin)
    const warnings = []

    const robotsResponse = await fetchWithTrace(robotsUrl, undefined, trace).catch(() => null)
    if (!robotsResponse?.ok) {
      warnings.push('robots.txt nao foi localizado ou retornou erro.')
    }

    const securityTxtResponse = await fetchWithTrace(securityTxtUrl, undefined, trace).catch(() => null)
    if (!securityTxtResponse?.ok) {
      warnings.push('security.txt nao foi localizado em /.well-known/security.txt.')
    }

    const optionsResponse = await fetchWithTrace(
      parsedUrl,
      {
        method: 'OPTIONS',
        headers,
      },
      trace,
    ).catch(() => null)

    const headResponse = await fetchWithTrace(
      parsedUrl,
      {
        method: 'HEAD',
        headers,
        redirect: 'follow',
      },
      trace,
    ).catch(() => null)

    const allowHeader = optionsResponse?.headers?.get?.('allow') || ''
    if (allowHeader && /put|delete|patch/i.test(allowHeader)) {
      findings.push(
        buildFinding({
          severity: 'low',
          title: 'Metodos adicionais expostos',
          evidence: `Header Allow retornou: ${allowHeader}`,
          recommendation: 'Confirmar se os metodos expostos fazem parte do contrato esperado.',
          impact: 'Nem sempre e um problema, mas pode indicar superficie de API maior do que o esperado para aquela rota.',
          qaExplanation: 'Esse achado sozinho nao significa vulnerabilidade, mas ajuda a descobrir endpoints com mais operacoes habilitadas do que o time imagina.',
          practicalPriority: 'monitorar',
          riskType: 'hardening',
          likelyLayers: ['backend', 'proxy'],
          investigateFirst: ['definicao de metodos da rota', 'gateway ou proxy para o endpoint', 'documentacao do contrato da API'],
        }),
      )
    }

    const manifestMatch = bodyText.match(/<link[^>]+rel=["']manifest["'][^>]+href=["']([^"']+)["']/i)
    const faviconMatch = bodyText.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)
    const manifestUrl = manifestMatch?.[1] ? new URL(manifestMatch[1], parsedUrl.origin) : null
    const faviconUrl = faviconMatch?.[1] ? new URL(faviconMatch[1], parsedUrl.origin) : null

    const manifestResponse = manifestUrl ? await fetchWithTrace(manifestUrl, undefined, trace).catch(() => null) : null
    const faviconResponse = faviconUrl ? await fetchWithTrace(faviconUrl, undefined, trace).catch(() => null) : null

    if (manifestUrl && !manifestResponse?.ok) {
      warnings.push('Manifest foi referenciado no HTML, mas nao respondeu com sucesso.')
    }

    if (faviconUrl && !faviconResponse?.ok) {
      warnings.push('Favicon foi referenciado no HTML, mas nao respondeu com sucesso.')
    }

    const setCookie = headersMap['set-cookie'] || ''
    if (setCookie && !/samesite/i.test(setCookie)) {
      findings.push(
        buildFinding({
          severity: 'medium',
          title: 'Cookie sem SameSite aparente',
          evidence: 'O header Set-Cookie nao parece conter SameSite.',
          recommendation: 'Avaliar SameSite=Lax ou Strict para cookies de sessao conforme o fluxo da aplicacao.',
          impact: 'Sem SameSite, o navegador tem menos protecao nativa contra alguns cenarios de cross-site request.',
          qaExplanation: 'SameSite ajuda o navegador a limitar quando cookies podem seguir em navegacoes cruzadas. Em fluxos autenticados, isso costuma ser uma protecao importante.',
          practicalPriority: 'recomendado',
          riskType: 'possivel vulnerabilidade',
          likelyLayers: ['backend', 'proxy', 'infraestrutura'],
          investigateFirst: ['criacao do cookie de sessao', 'middleware de autenticacao', 'regras de proxy que ajustam cookies'],
        }),
      )
    }

    const overview = buildOverview(findings)
    const finishedAtMs = nowMs()
    const snapshot = {
      status: response.status,
      headers: headersMap,
      bodyPreview: preview,
      allowHeader,
      robotsStatus: robotsResponse?.status || 0,
      securityTxtStatus: securityTxtResponse?.status || 0,
      headStatus: headResponse?.status || 0,
      manifestStatus: manifestResponse?.status || 0,
      faviconStatus: faviconResponse?.status || 0,
    }

    return res.json({
      ok: true,
      findings,
      summary: summarizeFindings(findings),
      overview,
      execution: {
        mode: 'baseline-passivo',
        durationMs: finishedAtMs - startedAtMs,
        requestCount: trace.requestCount,
        checkedUrls: trace.checkedUrls,
      },
      snapshot,
      warnings,
      prompt: buildSecurityPrompt(
        {
          projectName: String(req.body?.projectName || ''),
          moduleName: String(req.body?.moduleName || ''),
          environment: String(req.body?.environment || ''),
          name: String(req.body?.name || ''),
          url: parsedUrl.toString(),
        },
        findings,
        snapshot,
        overview,
      ),
    })
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error instanceof Error ? error.message : 'Nao foi possivel executar o Security Smoke.',
    })
  }
})

export default router
