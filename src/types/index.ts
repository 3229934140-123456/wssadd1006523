export interface SourceItem {
  id: string
  url: string
  platform: string
  dateFound: string
  title: string
  author: string
  description: string
  isEarliest?: boolean
  confidence?: 'high' | 'medium' | 'low'
}

export interface TextEvidence {
  id: string
  content: string
  source: string
  dateFound: string
  quotedCount?: number
}

export interface LocationInfo {
  id: string
  description: string
  confirmed: boolean
  source: string
}

export interface PartyInfo {
  id: string
  name: string
  role: string
  source: string
  contacted: boolean
}

export interface CaseInfo {
  id: string
  title: string
  summary: string
  createdAt: string
  updatedAt: string
  sources: SourceItem[]
  textEvidences: TextEvidence[]
  locations: LocationInfo[]
  parties: PartyInfo[]
}

export interface ChecklistItem {
  id: string
  content: string
  checked: boolean
  priority: 'urgent' | 'important' | 'normal'
  note?: string
}

export interface Checklist {
  earliestSources: ChecklistItem[]
  repeatedClaims: ChecklistItem[]
  unconfirmed: ChecklistItem[]
  sourcesToContact: ChecklistItem[]
}

export interface CompareMaterial {
  id: string
  sourceUrl: string
  platform: string
  title: string
  caption: string
  uploadDate: string
  author: string
  videoNote: string
  titleNote: string
  captionNote: string
  editTraces: string[]
  alteredPhrases: string[]
  marketingRewrites: string[]
}

export interface InterviewQuestion {
  id: string
  content: string
  category: 'confirmed' | 'pending' | 'misleading'
  whoToAsk: string
  note?: string
}

export interface InterviewGuide {
  confirmed: InterviewQuestion[]
  pending: InterviewQuestion[]
  misleading: InterviewQuestion[]
}

export interface AppState {
  caseInfo: CaseInfo | null
  checklist: Checklist | null
  compareMaterials: CompareMaterial[]
  interviewGuide: InterviewGuide | null
}

declare global {
  interface Window {
    electronAPI?: {
      exportReport: (data: unknown) => Promise<{ success: boolean; path?: string }>
    }
  }
}
