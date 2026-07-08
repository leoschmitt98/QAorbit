import {
  Bot,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FlaskConical,
  Sparkles,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ProgressBar } from '@/components/ui/progress-bar'
import { labEnvironments, labTools } from '@/data/labs-mock-data'
import type { LabAssistantContext, LabDifficulty, QaOrbitLab } from '@/types/labs'
import { handleAskLabAssistant } from '@/utils/lab-assistant'

function difficultyTone(difficulty: LabDifficulty): 'success' | 'warning' | 'info' {
  if (difficulty === 'Inicial') return 'success'
  if (difficulty === 'Intermediario') return 'warning'
  return 'info'
}

export function DifficultyBadge({ difficulty }: { difficulty: LabDifficulty }) {
  return <Badge tone={difficultyTone(difficulty)}>{difficulty}</Badge>
}

export function LabsHero({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-accent/20 bg-panel/90 p-6 shadow-glow sm:p-8">
      <div className="absolute inset-0 bg-gradient-to-br from-accent/15 via-transparent to-accent-soft/10" />
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full border border-accent/15 bg-accent/5 blur-2xl" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-4xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            <Sparkles className="h-4 w-4" />
            {eyebrow}
          </div>
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
            <p className="max-w-3xl text-sm leading-7 text-muted sm:text-base">{description}</p>
          </div>
        </div>
        {action ? <div className="flex flex-wrap gap-3">{action}</div> : null}
      </div>
    </section>
  )
}

export function LabsSectionTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{eyebrow}</p> : null}
        <h2 className="font-display text-2xl font-bold text-foreground">{title}</h2>
        {description ? <p className="max-w-3xl text-sm leading-6 text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function LabCard({
  lab,
  onOpen,
  compact = false,
}: {
  lab: QaOrbitLab
  onOpen: (lab: QaOrbitLab) => void
  compact?: boolean
}) {
  const environment = labEnvironments.find((item) => item.id === lab.environmentId)
  const tools = lab.toolIds.map((id) => labTools.find((tool) => tool.id === id)).filter(Boolean)

  return (
    <Card className={lab.isRecommended ? 'relative flex h-full flex-col gap-5 overflow-hidden border-accent/35 bg-gradient-to-br from-accent/10 via-panel/90 to-panel/90' : 'flex h-full flex-col gap-5'}>
      {lab.isRecommended ? (
        <div className="absolute right-0 top-0 rounded-bl-2xl border-b border-l border-accent/25 bg-accent/15 px-3 py-2 text-xs font-semibold text-accent">
          Recomendado
        </div>
      ) : null}

      <div className="flex items-start gap-4 pr-16">
        <div className="rounded-2xl border border-accent/20 bg-accent/10 p-3">
          <FlaskConical className="h-5 w-5 text-accent" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={lab.difficulty} />
            <Badge tone={lab.status === 'Concluido' ? 'success' : lab.status === 'Em andamento' ? 'warning' : 'neutral'}>
              {lab.status}
            </Badge>
          </div>
          <h3 className="mt-3 font-display text-xl font-bold text-foreground">{lab.title}</h3>
          <p className="mt-2 text-sm leading-6 text-muted">{lab.description}</p>
        </div>
      </div>

      {!compact ? <InfoBlock label="Objetivo" value={lab.objective} /> : null}

      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-muted">Ferramentas</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {tools.map((tool) => <Badge key={tool?.id}>{tool?.name}</Badge>)}
        </div>
      </div>

      <div className="mt-auto space-y-4">
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
          <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-accent" />{lab.estimatedMinutes} min</span>
          <span className="inline-flex items-center gap-2"><ExternalLink className="h-4 w-4 text-accent" />{environment?.name}</span>
        </div>
        {lab.progressPercent > 0 ? <ProgressBar value={lab.progressPercent} /> : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => onOpen(lab)}>
            {lab.progressPercent > 0 && lab.progressPercent < 100 ? 'Continuar lab' : 'Abrir lab'}
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => handleAskLabAssistant({
              source: 'lab',
              title: lab.title,
              description: lab.objective,
              question: 'Como concluo este laboratorio usando as ferramentas indicadas?',
              tools: tools.map((tool) => tool?.name ?? ''),
              environment: environment?.name,
            })}
          >
            <Bot className="mr-2 h-4 w-4" />
            Assistente
          </Button>
        </div>
      </div>
    </Card>
  )
}

export function LabAssistantCard({ context }: { context?: Partial<LabAssistantContext> }) {
  return (
    <Card className="overflow-hidden border-accent/25 bg-gradient-to-br from-accent/12 via-panel/90 to-accent-soft/8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl border border-accent/25 bg-accent/15 p-3"><Bot className="h-6 w-6 text-accent" /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Assistente de Laboratorio</p>
            <h3 className="mt-2 font-display text-xl font-bold text-foreground">Orientacao focada no uso do QA Orbit</h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              Pergunte como abrir uma ferramenta, escolher um ambiente ou concluir uma exploracao pratica.
            </p>
          </div>
        </div>
        <Button onClick={() => handleAskLabAssistant({
          source: context?.source ?? 'labs',
          title: context?.title ?? 'QA Orbit Labs',
          description: context?.description ?? 'Quero explorar uma funcionalidade do QA Orbit.',
          question: context?.question ?? 'Qual laboratorio devo executar e quais ferramentas devo abrir?',
          tools: context?.tools,
          environment: context?.environment,
        })}>
          <Bot className="mr-2 h-4 w-4" />
          Perguntar ao assistente
        </Button>
      </div>
    </Card>
  )
}

export function CompletionItem({ label, complete }: { label: string; complete: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-white/[0.02] p-4">
      <CheckCircle2 className={complete ? 'h-5 w-5 text-success' : 'h-5 w-5 text-muted/40'} />
      <span className={complete ? 'text-sm font-medium text-foreground' : 'text-sm text-muted'}>{label}</span>
    </div>
  )
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-black/15 p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="mt-2 text-sm leading-6 text-foreground">{value}</p>
    </div>
  )
}
