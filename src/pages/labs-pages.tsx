import { useMemo } from 'react'
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Monitor,
  Play,
  Star,
  Target,
  Wrench,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CompletionItem,
  DifficultyBadge,
  LabAssistantCard,
  LabCard,
  LabsHero,
  LabsSectionTitle,
} from '@/components/labs/labs-components'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatCard } from '@/components/ui/stat-card'
import { labEnvironments, labsOverview, labsProgress, labTools, qaOrbitLabs } from '@/data/labs-mock-data'
import type { QaOrbitLab } from '@/types/labs'
import { handleAskLabAssistant } from '@/utils/lab-assistant'

export function LabsHomePage() {
  const navigate = useNavigate()
  const activeLab = qaOrbitLabs.find((lab) => lab.status === 'Em andamento')
  const mostUsedTools = [...labTools].sort((a, b) => b.usageCount - a.usageCount).slice(0, 4)

  return (
    <div className="space-y-8">
      <LabsHero
        eyebrow="QA Orbit Labs"
        title="Explore o QA Orbit em sistemas web reais"
        description="Escolha um laboratorio, abra um ambiente publico e valide na pratica como as ferramentas do QA Orbit funcionam juntas."
        action={
          <>
            <Button onClick={() => navigate('/labs/laboratorios')}>Explorar labs</Button>
            <Button variant="secondary" onClick={() => navigate('/labs/ferramentas')}>Ver ferramentas</Button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FlaskConical} label="Labs em andamento" value={String(labsOverview.activeLabs)} helper="exploracoes ativas" />
        <StatCard icon={CheckCircle2} label="Labs concluidos" value={String(labsOverview.completedLabs)} helper="resultados registrados" />
        <StatCard icon={Wrench} label="Ferramentas exploradas" value={`${labsOverview.exploredTools}/${labsOverview.totalTools}`} helper="recursos do QA Orbit" />
        <StatCard icon={Star} label="Pontuacao" value={String(labsOverview.score)} helper="pontos de exploracao" />
      </section>

      {activeLab ? (
        <section className="space-y-4">
          <LabsSectionTitle eyebrow="Lab em andamento" title={activeLab.title} description={activeLab.objective} />
          <Card className="overflow-hidden border-accent/30 bg-gradient-to-r from-accent/12 via-panel/90 to-panel/90">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-3xl flex-1 space-y-4">
                <div className="flex flex-wrap gap-2"><DifficultyBadge difficulty={activeLab.difficulty} /><Badge tone="warning">Em andamento</Badge></div>
                <ProgressBar value={activeLab.progressPercent} />
                <p className="text-sm text-muted">{activeLab.progressPercent}% concluido</p>
              </div>
              <Button onClick={() => navigate(`/labs/laboratorios?lab=${activeLab.id}`)}>Continuar lab<Play className="ml-2 h-4 w-4" /></Button>
            </div>
          </Card>
        </section>
      ) : null}

      <section className="space-y-4">
        <LabsSectionTitle eyebrow="Exploracoes recomendadas" title="Laboratorios praticos" description="Cenarios objetivos para validar recursos do QA Orbit." action={<Button variant="secondary" onClick={() => navigate('/labs/laboratorios')}>Ver todos</Button>} />
        <div className="grid gap-5 lg:grid-cols-3">
          {qaOrbitLabs.filter((lab) => lab.isRecommended).map((lab) => <LabCard key={lab.id} lab={lab} compact onOpen={() => navigate(`/labs/laboratorios?lab=${lab.id}`)} />)}
        </div>
      </section>

      <section className="space-y-4">
        <LabsSectionTitle eyebrow="Mais utilizadas" title="Ferramentas em destaque" description="Abra diretamente os recursos mais explorados neste workspace." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {mostUsedTools.map((tool) => (
            <Card key={tool.id} className="flex h-full flex-col">
              <Wrench className="h-5 w-5 text-accent" />
              <h3 className="mt-4 font-display text-lg font-bold text-foreground">{tool.name}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{tool.description}</p>
              <div className="mt-4 flex items-center justify-between"><Badge>{tool.usageCount} usos</Badge><Button variant="ghost" onClick={() => navigate(`/labs/ferramentas?tool=${tool.id}`)}>Detalhes</Button></div>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <LabsSectionTitle eyebrow="Ambientes recomendados" title="Sistemas publicos prontos para explorar" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {labEnvironments.filter((environment) => environment.isRecommended).map((environment) => (
            <EnvironmentSummary key={environment.id} environmentId={environment.id} />
          ))}
        </div>
      </section>

      <Card className="border-accent/25 bg-gradient-to-r from-accent/10 to-transparent">
        <p className="text-xs uppercase tracking-[0.18em] text-accent">Ultima atividade</p>
        <h3 className="mt-2 font-display text-xl font-bold text-foreground">{labsOverview.lastActivity}</h3>
        <p className="mt-1 text-sm text-muted">{labsOverview.lastActivityDetail}</p>
      </Card>

      <LabAssistantCard />
    </div>
  )
}

export function LabsCatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedLab = qaOrbitLabs.find((lab) => lab.id === searchParams.get('lab')) ?? null

  function openLab(lab: QaOrbitLab) {
    setSearchParams({ lab: lab.id })
  }

  return (
    <div className="space-y-8">
      <LabsHero eyebrow="Labs" title="Explore uma ferramenta com objetivo e resultado definidos" description="Cada lab conecta recursos do QA Orbit a um ambiente publico. Nenhuma acao externa e executada automaticamente." />
      <div className="grid gap-5 lg:grid-cols-2">{qaOrbitLabs.map((lab) => <LabCard key={lab.id} lab={lab} onOpen={openLab} />)}</div>

      {selectedLab ? <LabDetail lab={selectedLab} /> : null}
    </div>
  )
}

export function LabsEnvironmentsPage() {
  return (
    <div className="space-y-8">
      <LabsHero eyebrow="Ambientes" title="Sistemas web publicos para exploracao" description="Abra um ambiente e use as ferramentas indicadas para validar fluxos reais sem depender de integracao externa." />
      <div className="grid gap-5 md:grid-cols-2">
        {labEnvironments.map((environment) => {
          const tools = environment.recommendedToolIds.map((id) => labTools.find((tool) => tool.id === id)).filter(Boolean)
          return (
            <Card key={environment.id} className="flex h-full flex-col gap-6 overflow-hidden p-0">
              <div className={`bg-gradient-to-br ${environment.accent} p-6`}>
                <div className="flex items-start justify-between gap-4"><div className="rounded-2xl border border-white/10 bg-black/15 p-3"><Monitor className="h-6 w-6 text-accent" /></div>{environment.isRecommended ? <Badge tone="success">Recomendado</Badge> : null}</div>
                <h2 className="mt-5 font-display text-2xl font-bold text-foreground">{environment.name}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{environment.description}</p>
              </div>
              <div className="flex flex-1 flex-col gap-5 px-6 pb-6">
                <InfoBlock label="Tipo de sistema" value={environment.systemType} />
                <TagSection label="Ferramentas recomendadas" values={tools.map((tool) => tool?.name ?? '')} />
                <div className="mt-auto flex flex-col gap-2 sm:flex-row">
                  <Button className="flex-1" onClick={() => window.open(environment.url, '_blank', 'noopener,noreferrer')}><ExternalLink className="mr-2 h-4 w-4" />Abrir ambiente</Button>
                  <Button variant="secondary" className="flex-1" onClick={() => handleAskLabAssistant({ source: 'environment', title: environment.name, description: environment.description, environment: environment.name, tools: tools.map((tool) => tool?.name ?? ''), question: 'Qual laboratorio e recomendado para este ambiente?' })}><Bot className="mr-2 h-4 w-4" />Assistente</Button>
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export function LabsToolsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedTool = labTools.find((tool) => tool.id === searchParams.get('tool')) ?? null

  return (
    <div className="space-y-8">
      <LabsHero eyebrow="Ferramentas" title="Recursos disponiveis no QA Orbit" description="Consulte o que cada ferramenta faz, quando usar e quais labs e ambientes combinam com ela." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {labTools.map((tool) => (
          <Card key={tool.id} className={selectedTool?.id === tool.id ? 'flex h-full flex-col border-accent/40 bg-accent/8' : 'flex h-full flex-col'}>
            <div className="flex items-start justify-between gap-3"><div className="rounded-2xl bg-accent/10 p-3"><Wrench className="h-5 w-5 text-accent" /></div><Badge>{tool.usageCount} usos</Badge></div>
            <h2 className="mt-4 font-display text-xl font-bold text-foreground">{tool.name}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-muted">{tool.description}</p>
            <Button className="mt-5 w-full" onClick={() => setSearchParams({ tool: tool.id })}>Abrir detalhes</Button>
          </Card>
        ))}
      </div>

      {selectedTool ? (
        <section className="space-y-5">
          <LabsSectionTitle eyebrow="Ferramenta selecionada" title={selectedTool.name} description={selectedTool.description} action={<Button onClick={() => navigate(selectedTool.route)}>Abrir ferramenta</Button>} />
          <Card className="space-y-6 border-accent/25">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-muted">Casos de uso</p>
              <div className="mt-3 space-y-3">{selectedTool.useCases.map((useCase) => <CompletionItem key={useCase} label={useCase} complete />)}</div>
            </div>
            <RelatedLabs labIds={selectedTool.recommendedLabIds} />
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-muted">Ambientes recomendados</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">{selectedTool.recommendedEnvironmentIds.map((id) => <EnvironmentSummary key={id} environmentId={id} />)}</div>
            </div>
            <Button variant="secondary" onClick={() => handleAskLabAssistant({ source: 'tool', title: selectedTool.name, description: selectedTool.description, tools: [selectedTool.name], question: 'Como usar esta ferramenta e qual laboratorio devo executar primeiro?' })}><Bot className="mr-2 h-4 w-4" />Como usar esta ferramenta?</Button>
          </Card>
        </section>
      ) : null}
    </div>
  )
}

export function LabsProgressPage() {
  const progressItems = useMemo(() => labsProgress.map((progress) => ({ ...progress, lab: qaOrbitLabs.find((lab) => lab.id === progress.labId) })).filter((item) => item.lab), [])

  return (
    <div className="space-y-8">
      <LabsHero eyebrow="Meu Progresso" title="Acompanhe suas exploracoes no QA Orbit" description="Veja labs ativos, resultados concluidos, ferramentas abertas e a ultima atividade registrada." />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Target} label="Progresso geral" value={`${labsOverview.overallProgress}%`} helper="todos os labs" />
        <StatCard icon={CheckCircle2} label="Labs concluidos" value={String(labsOverview.completedLabs)} helper="resultados atingidos" />
        <StatCard icon={Wrench} label="Ferramentas exploradas" value={String(labsOverview.exploredTools)} helper={`de ${labsOverview.totalTools}`} />
        <StatCard icon={Star} label="Pontuacao" value={String(labsOverview.score)} helper="pontos de exploracao" />
      </section>
      <section className="space-y-4">
        <LabsSectionTitle title="Progresso por laboratorio" description="Retome uma exploracao ou consulte um resultado ja concluido." />
        <div className="space-y-4">
          {progressItems.map(({ lab, ...progress }) => lab ? (
            <Card key={progress.id}>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h3 className="font-display text-xl font-bold text-foreground">{lab.title}</h3><Badge tone={progress.status === 'Concluido' ? 'success' : progress.status === 'Em andamento' ? 'warning' : 'neutral'}>{progress.status}</Badge></div><p className="mt-2 text-sm text-muted">{lab.expectedResult}</p></div>
                <div className="w-full space-y-2 lg:max-w-md"><div className="flex justify-between text-sm"><span className="text-muted">{progress.score} pontos</span><span className="font-semibold text-foreground">{progress.progressPercent}%</span></div><ProgressBar value={progress.progressPercent} /></div>
              </div>
            </Card>
          ) : null)}
        </div>
      </section>
      <Card className="border-accent/25 bg-gradient-to-r from-accent/10 to-transparent"><p className="text-xs uppercase tracking-[0.18em] text-accent">Ultima atividade</p><h3 className="mt-2 font-display text-xl font-bold text-foreground">{labsOverview.lastActivity}</h3><p className="mt-1 text-sm text-muted">{labsOverview.lastActivityDetail}</p></Card>
    </div>
  )
}

function LabDetail({ lab }: { lab: QaOrbitLab }) {
  const environment = labEnvironments.find((item) => item.id === lab.environmentId)
  const tools = lab.toolIds.map((id) => labTools.find((tool) => tool.id === id)).filter(Boolean)
  return (
    <section className="space-y-5">
      <LabsSectionTitle eyebrow="Lab selecionado" title={lab.title} description={lab.objective} />
      <Card className="space-y-6 border-accent/25">
        <div className="grid gap-4 md:grid-cols-3"><InfoBlock label="Ambiente" value={environment?.name ?? '-'} /><InfoBlock label="Tempo estimado" value={`${lab.estimatedMinutes} minutos`} /><InfoBlock label="Resultado esperado" value={lab.expectedResult} /></div>
        <TagSection label="Ferramentas" values={tools.map((tool) => tool?.name ?? '')} />
        <div><p className="text-xs uppercase tracking-[0.16em] text-muted">Desafio</p><div className="mt-3 space-y-3">{lab.instructions.map((instruction, index) => <CompletionItem key={instruction} label={`${index + 1}. ${instruction}`} complete={index < Math.ceil((lab.instructions.length * lab.progressPercent) / 100)} />)}</div></div>
        <div className="rounded-2xl border border-border bg-black/15 p-4"><p className="text-xs uppercase tracking-[0.16em] text-muted">Criterios de conclusao</p><ul className="mt-3 space-y-2 text-sm text-foreground">{lab.successCriteria.map((criterion) => <li key={criterion}>- {criterion}</li>)}</ul></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {environment ? <Button onClick={() => window.open(environment.url, '_blank', 'noopener,noreferrer')}><ExternalLink className="mr-2 h-4 w-4" />Abrir ambiente</Button> : null}
          <Button variant="secondary" onClick={() => handleAskLabAssistant({ source: 'challenge', title: lab.title, description: lab.objective, tools: tools.map((tool) => tool?.name ?? ''), environment: environment?.name, question: 'Como concluir este desafio usando o QA Orbit?' })}><Bot className="mr-2 h-4 w-4" />Como concluir este desafio?</Button>
        </div>
      </Card>
    </section>
  )
}

function RelatedLabs({ labIds }: { labIds: string[] }) {
  const labs = labIds.map((id) => qaOrbitLabs.find((lab) => lab.id === id)).filter(Boolean)
  return <div><p className="text-xs uppercase tracking-[0.16em] text-muted">Labs recomendados</p><div className="mt-3 grid gap-3 md:grid-cols-2">{labs.map((lab) => lab ? <div key={lab.id} className="rounded-2xl border border-border bg-black/15 p-4"><FlaskConical className="h-4 w-4 text-accent" /><p className="mt-3 font-semibold text-foreground">{lab.title}</p><p className="mt-1 text-sm text-muted">{lab.objective}</p></div> : null)}</div></div>
}

function EnvironmentSummary({ environmentId }: { environmentId: string }) {
  const environment = labEnvironments.find((item) => item.id === environmentId)
  if (!environment) return null
  return <Card className="flex h-full flex-col"><Monitor className="h-5 w-5 text-accent" /><h3 className="mt-4 font-display text-lg font-bold text-foreground">{environment.name}</h3><p className="mt-2 flex-1 text-sm leading-6 text-muted">{environment.systemType}</p><Button variant="secondary" className="mt-4 w-full" onClick={() => window.open(environment.url, '_blank', 'noopener,noreferrer')}><ExternalLink className="mr-2 h-4 w-4" />Abrir ambiente</Button></Card>
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-border bg-black/15 p-4"><p className="text-xs uppercase tracking-[0.16em] text-muted">{label}</p><p className="mt-2 text-sm font-semibold leading-6 text-foreground">{value}</p></div>
}

function TagSection({ label, values }: { label: string; values: string[] }) {
  return <div><p className="text-xs uppercase tracking-[0.16em] text-muted">{label}</p><div className="mt-2 flex flex-wrap gap-2">{values.map((value) => <Badge key={value} tone="warning">{value}</Badge>)}</div></div>
}
