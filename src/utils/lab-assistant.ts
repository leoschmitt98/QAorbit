import { QA_ORBIT_INSTRUCTOR_GPT_URL } from '@/config/external-links'
import type { LabAssistantContext } from '@/types/labs'

const STORAGE_KEY = 'qa-orbit-lab-assistant-context'

export function buildLabAssistantPrompt(context: LabAssistantContext) {
  const lines = [
    'Estou explorando uma funcionalidade no QA Orbit Labs.',
    `Contexto: ${context.source}`,
    `Titulo: ${context.title}`,
    `Objetivo: ${context.description}`,
  ]

  if (context.tools?.length) lines.push(`Ferramentas: ${context.tools.join(', ')}`)
  if (context.environment) lines.push(`Ambiente: ${context.environment}`)

  lines.push(
    `Pergunta: ${context.question || 'Oriente como usar as ferramentas do QA Orbit para concluir esta exploracao.'}`,
    'Restricao: concentre a resposta no uso do QA Orbit, sem transformar a orientacao em curso ou aula de QA.',
  )

  return lines.join('\n')
}

export function handleAskLabAssistant(context: LabAssistantContext) {
  const payload = {
    ...context,
    prompt: buildLabAssistantPrompt(context),
    createdAt: new Date().toISOString(),
  }

  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  window.open(QA_ORBIT_INSTRUCTOR_GPT_URL, '_blank', 'noopener,noreferrer')
}
