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
  dateUncertain?: boolean
  materialId?: string
  fromInterview?: boolean
}

export interface TextEvidence {
  id: string
  content: string
  source: string
  dateFound: string
  quotedCount?: number
  dateUncertain?: boolean
  fromInterview?: boolean
}

export interface LocationInfo {
  id: string
  description: string
  confirmed: boolean
  source: string
  dateFound?: string
  dateUncertain?: boolean
  fromInterview?: boolean
}

export interface PartyInfo {
  id: string
  name: string
  role: string
  source: string
  contacted: boolean
  dateFound?: string
  dateUncertain?: boolean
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
  checklistItemId?: string
  checklistCategory?: keyof Checklist
  askedAndClear?: boolean
  answer?: string
  denied?: boolean
  newLeads?: NewLead[]
}

export interface NewLead {
  id: string
  kind: 'time' | 'location' | 'claim' | 'source'
  content: string
  imported: boolean
}

export type TabKey = 'case' | 'compare' | 'interview' | 'review'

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
  assignedTasks: AssignedTask[]
}

export type TimelineItemKind = 'source' | 'text' | 'location' | 'party'

export interface TimelineItem {
  id: string
  kind: TimelineItemKind
  sortKey: string
  dateLabel: string
  dateUncertain: boolean
  title: string
  detail: string
  meta: string
  refId: string
  sourceScore?: number
  sourceReasons?: string[]
  reasonsWithImpact?: Array<{ label: string; impact: number; positive: boolean }>
}

export type CompareAnnotationType = 'editTraces' | 'alteredPhrases' | 'marketingRewrites'

export type TaskTargetType = 'checklist' | 'interview' | 'sourceCandidate'

export interface AssignedTask {
  id: string
  targetType: TaskTargetType
  targetRefId: string
  category?: string
  title: string
  assignee: string
  deadline: string
  completed: boolean
  note?: string
  createdAt: string
}

export interface PendingAnnotationImport {
  materialId: string
  materialPlatform: string
  materialAuthor: string
  annotationType: CompareAnnotationType
  annotationLabel: string
  annotationText: string
}

declare global {
  interface Window {
    electronAPI?: {
      exportReport: (data: unknown) => Promise<{ success: boolean; path?: string; error?: string }>
    }
  }
}
