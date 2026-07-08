export type LabDifficulty = 'Inicial' | 'Intermediario' | 'Avancado'
export type LabStatus = 'Nao iniciado' | 'Em andamento' | 'Concluido'

export interface QaOrbitLab {
  id: string
  title: string
  description: string
  objective: string
  toolIds: string[]
  environmentId: string
  expectedResult: string
  instructions: string[]
  successCriteria: string[]
  difficulty: LabDifficulty
  estimatedMinutes: number
  status: LabStatus
  progressPercent: number
  points: number
  isRecommended?: boolean
}

export interface LabEnvironment {
  id: string
  name: string
  description: string
  systemType: string
  url: string
  recommendedToolIds: string[]
  isRecommended?: boolean
  accent: string
}

export interface LabTool {
  id: string
  name: string
  description: string
  route: string
  icon: string
  useCases: string[]
  recommendedLabIds: string[]
  recommendedEnvironmentIds: string[]
  usageCount: number
}

export interface LabProgress {
  id: string
  labId: string
  status: LabStatus
  progressPercent: number
  score: number
  startedAt?: string
  completedAt?: string
}

export interface LabAssistantContext {
  source: 'lab' | 'tool' | 'environment' | 'challenge' | 'labs'
  title: string
  description: string
  question?: string
  tools?: string[]
  environment?: string
}
