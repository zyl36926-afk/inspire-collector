export type Domain = 'copywriting' | 'science' | 'video' | 'music'
export type DomainLabel = '文案' | '科研' | '视频' | '音乐'

export interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

export interface InspirationEntry {
  date: string
  category: Domain
  theme: string
  coreIdea: string
  discussionPoints: string[]
  finalOutput: string
  nextSteps: string[]
  tags: string[]
  related: string[]
  status: '有效' | '已丢弃'
}

export interface HistoryItem {
  id: string
  date: string
  category: Domain
  theme: string
  summary: string
}

export type UIState = 'IDLE' | 'TYPING' | 'WAITING' | 'STREAMING' | 'SAVING'

export const DOMAIN_LABELS: Record<Domain, DomainLabel> = {
  copywriting: '文案',
  science: '科研',
  video: '视频',
  music: '音乐',
}

export const DOMAIN_LIST: Domain[] = ['copywriting', 'science', 'video', 'music']
