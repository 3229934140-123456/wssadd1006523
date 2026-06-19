import { v4 as uuidv4 } from 'uuid'
import type {
  CaseInfo,
  SourceItem,
  TextEvidence,
  LocationInfo,
  PartyInfo,
  Checklist,
  ChecklistItem,
  InterviewGuide,
  InterviewQuestion,
  CompareMaterial,
  TimelineItem,
  TimelineItemKind,
  CompareAnnotationType
} from '../types'

export function createEmptyCase(): CaseInfo {
  const now = new Date().toISOString()
  return {
    id: uuidv4(),
    title: '',
    summary: '',
    createdAt: now,
    updatedAt: now,
    sources: [],
    textEvidences: [],
    locations: [],
    parties: []
  }
}

export function createEmptySource(): SourceItem {
  return {
    id: uuidv4(),
    url: '',
    platform: '抖音',
    dateFound: new Date().toISOString().slice(0, 10),
    title: '',
    author: '',
    description: '',
    isEarliest: false,
    confidence: 'medium',
    dateUncertain: false
  }
}

export function createEmptyTextEvidence(): TextEvidence {
  return {
    id: uuidv4(),
    content: '',
    source: '',
    dateFound: new Date().toISOString().slice(0, 10),
    quotedCount: 0,
    dateUncertain: false
  }
}

export function createEmptyLocation(): LocationInfo {
  return {
    id: uuidv4(),
    description: '',
    confirmed: false,
    source: '',
    dateFound: '',
    dateUncertain: false
  }
}

export function createEmptyParty(): PartyInfo {
  return {
    id: uuidv4(),
    name: '',
    role: '',
    source: '',
    contacted: false,
    dateFound: '',
    dateUncertain: false
  }
}

// ========== 工具函数：字符串规范化 + 相似度 ==========

function normalizeText(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, '')
    .replace(/[，。、！？!?,.~～""''「」『』（）()【】\[\]《》<>…—\-—]/g, '')
    .toLowerCase()
}

export function similarity(a: string, b: string): number {
  const na = normalizeText(a)
  const nb = normalizeText(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  const minLen = Math.min(na.length, nb.length)
  if (minLen < 4) return 0

  let matches = 0
  const window = Math.max(2, Math.floor(minLen / 4))
  for (let i = 0; i <= na.length - window; i++) {
    const sub = na.slice(i, i + window)
    if (nb.includes(sub)) matches++
  }
  const possible = Math.max(1, na.length - window + 1)
  return matches / possible
}

function findSimilarGroups(items: { id: string; text: string; extra?: string }[], threshold = 0.55) {
  const groups: { items: typeof items; canonical: string }[] = []
  items.forEach(item => {
    const text = item.text
    if (!text.trim()) return
    let placed = false
    for (const g of groups) {
      if (similarity(g.canonical, text) >= threshold) {
        g.items.push(item)
        placed = true
        break
      }
    }
    if (!placed) {
      groups.push({ items: [item], canonical: text })
    }
  })
  return groups
}

// ========== 工具函数：陈述句转采访提问句 ==========

function toQuestion(statement: string, category: 'pending' | 'misleading' = 'pending'): string {
  const s = statement.trim().replace(/[。！？.!?]+$/, '')

  if (category === 'misleading') {
    if (/是否/.test(s) || /^请问/.test(s) || /\?$/.test(statement)) return statement
    if (s.startsWith('网传') || s.startsWith('网上流传')) {
      return `请问官方是否注意到"${s.slice(0, 40)}${s.length > 40 ? '…' : ''}"？是否与事实相符？`
    }
    return `针对"${s.slice(0, 36)}${s.length > 36 ? '…' : ''}"，官方能否说明真实情况？`
  }

  if (s.startsWith('是否存在') || s.startsWith('是否有')) {
    return `请问：${s}？请说明具体情况。`
  }
  if (s.includes('是否')) {
    return `请确认：${s}？能否提供相关依据？`
  }
  if (s.startsWith('事件') && s.includes('时间') && s.includes('地点')) {
    return '请介绍本次事件发生的具体时间、地点和基本经过？'
  }
  if (s.includes('人员伤亡') || s.includes('伤亡情况')) {
    return '本次事件造成的人员伤亡情况如何？目前救治进展怎样？'
  }
  if (s.includes('姓名') || s.includes('年龄') || s.includes('身份')) {
    return '涉事人员的姓名、年龄、身份等信息能否予以公布？信息来源是什么？'
  }
  if (s.includes('当事人') && s.includes('陈述')) {
    return '当事人目前是否愿意接受采访？能否提供其书面或口头陈述？'
  }
  if (s.includes('起因') || s.includes('导火索')) {
    return '请介绍本次事件的起因，是否存在深层次的背景或矛盾？'
  }
  if (s.includes('经过') || s.includes('时间线')) {
    return '能否按时间线还原事件的完整经过？每个关键节点是否有两个以上独立信源佐证？'
  }
  if (s.includes('官方处置') || s.includes('警方')) {
    return '目前公安机关或相关部门的处置进展如何？是否已控制相关人员？'
  }
  if (s.includes('财产损失') || s.includes('受损')) {
    return '事件造成的财产损失情况如何？是否有官方评估数据？'
  }
  if (s.includes('追溯素材源头') || s.includes('最早素材')) {
    return '请问最早发布该素材的账号主体是谁？发布时是否经过平台审核？'
  }
  if (s.includes('剪辑') || s.includes('掐头去尾') || s.includes('拼接')) {
    return '网传视频是否经过剪辑、拼接或加速处理？平台能否提供原始上传版本？'
  }
  if (s.includes('知情人士') || s.includes('爆料') || s.includes('营销号')) {
    return '网上"知情人士爆料"类信息的来源是否核实？相关账号是否存在营销吸睛行为？'
  }
  if (s.includes('人肉搜索') || s.includes('个人隐私') || s.includes('身份证号')) {
    return '是否存在当事人个人信息遭网络泄露的情况？网安部门是否已介入调查？'
  }
  if (s.includes('群体对立') || s.includes('地域歧视') || s.includes('带节奏')) {
    return '对于网上出现的对立言论和恶意带节奏行为，平台和网安部门采取了哪些处置措施？'
  }
  if (s.includes('马赛克') || s.includes('化名') || s.includes('隐私保护')) {
    return '报道中涉及的未成年人、受害者家属等，编辑部应如何进行合理的隐私保护处理？'
  }
  if (s.includes('标题党') || s.includes('标题')) {
    return '在拟定标题时，如何既保证信息量又避免过度渲染、夸大其词？'
  }
  if (s.includes('联系') || s.includes('公安机关') || s.includes('宣传科')) {
    return `请联系相关部门核实：${s.slice(0, 40)}${s.length > 40 ? '…' : ''}？`
  }

  return `请核实并说明：${s}？`
}

// 将已确认陈述转化为采访中的复核问句
function toConfirmQuestion(fact: string): string {
  const s = fact.trim().replace(/[。！？.!?]+$/, '')
  if (!s) return ''
  if (s.startsWith('已核实：') || s.startsWith('已确认：')) {
    return `根据编辑部目前掌握的信息：${s.replace(/^已[核确]认：/, '')}。是否与贵方掌握的情况一致？如有出入，正确信息是什么？`
  }
  if (s.startsWith('【背景·已核实】')) {
    return `根据编辑部目前掌握的信息：${s.replace(/^【背景·已核实】/, '').split('——')[0].trim()}。请确认这一点是否与贵方掌握信息一致？`
  }
  if (s.includes('已联系')) {
    return `${s}。请问这与贵方掌握的情况是否一致？`
  }
  if (s.startsWith('事件地点') || s.includes('事件地点')) {
    return `我们目前了解到事件发生在：${s.replace(/^事件地点：/, '').replace(/（已核实）$/, '')}。请确认这一地点是否准确？`
  }
  if (s.startsWith('已确认最早公开素材')) {
    return `根据我们溯源，最早公开素材为：${s.replace(/^已确认最早公开素材：/, '')}。贵方是否了解更早的信息来源？`
  }
  return `根据编辑部目前核查：${s}。请贵方确认该信息是否准确？如有差异，请说明实际情况。`
}

// ========== 工具函数：生成时间线 ==========

const UNCERTAIN_SORT_KEY = '9999-99-99'

export function buildTimeline(caseInfo: CaseInfo, compareMaterials: CompareMaterial[] = [], checklist: Checklist | null = null): TimelineItem[] {
  const items: TimelineItem[] = []

  const quotedCountMap = new Map<string, number>()
  caseInfo.textEvidences.forEach(t => {
    if (t.quotedCount && t.quotedCount > 0) quotedCountMap.set(t.id, t.quotedCount)
  })

  const confirmedLocationIds = new Set(caseInfo.locations.filter(l => l.confirmed).map(l => l.id))

  const allDates: Date[] = []
  ;[...caseInfo.sources, ...caseInfo.textEvidences].forEach(item => {
    if (item.dateFound && !item.dateUncertain) {
      const d = new Date(item.dateFound)
      if (!isNaN(d.getTime())) allDates.push(d)
    }
  })
  const earliestDate = allDates.length > 0 ? new Date(Math.min(...allDates.map(d => d.getTime()))) : null

  const findEditMarks = (src: SourceItem): { hasEdit: boolean; hasAltered: boolean; hasMarketing: boolean; matchedPlatform?: string; matchedAuthor?: string } => {
    const norm = (s: string) => s.trim().toLowerCase()
    const match = compareMaterials.find(m => {
      const platMatch = m.platform && src.platform && norm(m.platform) === norm(src.platform)
      const authorMatch = (m.author && src.author && norm(m.author).includes(norm(src.author))) || (src.materialId && m.id === src.materialId)
      const titleMatch = m.title && src.title && similarity(m.title, src.title) >= 0.4
      return (platMatch && authorMatch) || (src.materialId && m.id === src.materialId) || (platMatch && titleMatch)
    })
    if (match) {
      return {
        hasEdit: match.editTraces.length > 0,
        hasAltered: match.alteredPhrases.length > 0,
        hasMarketing: match.marketingRewrites.length > 0,
        matchedPlatform: match.platform,
        matchedAuthor: match.author
      }
    }
    return { hasEdit: false, hasAltered: false, hasMarketing: false }
  }

  const computeSourceScore = (
    kind: TimelineItemKind,
    dateUncertain: boolean,
    dateFound: string | undefined,
    extra: {
      isEarliest?: boolean
      confidence?: string
      quotedCount?: number
      hasEdit?: boolean
      hasAltered?: boolean
      hasMarketing?: boolean
      locConfirmed?: boolean
    }
  ): { score: number; reasons: string[]; reasonsWithImpact: Array<{ label: string; impact: number; positive: boolean }> } => {
    let score = 0
    const reasons: string[] = []
    const reasonsWithImpact: Array<{ label: string; impact: number; positive: boolean }> = []

    const push = (label: string, impact: number, positive: boolean) => {
      score += impact
      reasons.push(`${label}（${positive ? '+' : ''}${impact}）`)
      reasonsWithImpact.push({ label, impact, positive })
    }

    if (!dateUncertain && dateFound) {
      let dateScore = 20
      if (earliestDate) {
        const thisDate = new Date(dateFound)
        if (!isNaN(thisDate.getTime())) {
          const daysDiff = Math.max(0, Math.round((thisDate.getTime() - earliestDate.getTime()) / (1000 * 60 * 60 * 24)))
          const penalty = Math.min(15, daysDiff * 2)
          dateScore = Math.max(5, 20 - penalty)
          if (daysDiff > 0) {
            push(`时间已确定，比最早素材晚 ${daysDiff} 天`, dateScore, true)
          } else {
            push('时间已确定，与最早素材日期一致', dateScore, true)
          }
        } else {
          push('时间已确定', 20, true)
        }
      } else {
        push('时间已确定', 20, true)
      }
    } else {
      push('时间不确定', 0, false)
    }

    if (kind === 'source') {
      if (extra.isEarliest) {
        push('标记为疑似最早素材', 30, true)
      }

      const conf = extra.confidence
      if (conf === 'high') {
        push('可信度高', 15, true)
      } else if (conf === 'medium') {
        push('可信度中', 8, true)
      }

      if (extra.hasEdit) {
        push('存在剪辑痕迹', -25, false)
      } else {
        push('未检测到剪辑', 10, true)
      }

      if (extra.hasAltered) {
        push('存在二次加工语句', -15, false)
      }
      if (extra.hasMarketing) {
        push('存在营销号改写痕迹', -12, false)
      }
    }

    if (kind === 'text') {
      const qc = extra.quotedCount || 0
      if (qc >= 5) {
        push(`被引用 ${qc} 次，传播度高`, 15, true)
      } else if (qc >= 2) {
        push(`被引用 ${qc} 次`, 8, true)
      }
    }

    if (kind === 'location') {
      if (extra.locConfirmed) {
        push('地点已核实', 25, true)
      } else {
        push('地点待核实', -5, false)
      }
    }

    if (kind === 'party') {
      reasons.push('当事人信息，通常不作为内容源头候选')
    }

    return { score, reasons, reasonsWithImpact }
  }

  caseInfo.sources.forEach(src => {
    const hasContent = src.url.trim() || src.title.trim() || src.description.trim()
    if (!hasContent) return
    const marks = findEditMarks(src)
    const { score, reasons, reasonsWithImpact } = computeSourceScore('source', !!src.dateUncertain || !src.dateFound, src.dateFound, {
      isEarliest: !!src.isEarliest,
      confidence: src.confidence,
      hasEdit: marks.hasEdit,
      hasAltered: marks.hasAltered,
      hasMarketing: marks.hasMarketing
    })
    items.push({
      id: uuidv4(),
      kind: 'source',
      sortKey: src.dateUncertain || !src.dateFound ? UNCERTAIN_SORT_KEY : src.dateFound,
      dateLabel: src.dateFound || '时间不详',
      dateUncertain: !!src.dateUncertain || !src.dateFound,
      title: `【${src.platform}】${src.title || '（无标题素材）'}${marks.matchedPlatform ? '（已关联比对）' : ''}`,
      detail: src.description || src.url || '（无描述）',
      meta: src.author ? `发布者：${src.author}` : '发布者：匿名',
      refId: src.id,
      sourceScore: score,
      sourceReasons: reasons,
      reasonsWithImpact
    })
  })

  caseInfo.textEvidences.forEach(t => {
    if (!t.content.trim()) return
    const { score, reasons, reasonsWithImpact } = computeSourceScore('text', !!t.dateUncertain || !t.dateFound, t.dateFound, {
      quotedCount: t.quotedCount || 0
    })
    items.push({
      id: uuidv4(),
      kind: 'text',
      sortKey: t.dateUncertain || !t.dateFound ? UNCERTAIN_SORT_KEY : t.dateFound,
      dateLabel: t.dateFound || '时间不详',
      dateUncertain: !!t.dateUncertain || !t.dateFound,
      title: `【文字证据】${t.content.slice(0, 32)}${t.content.length > 32 ? '…' : ''}`,
      detail: t.content,
      meta: t.source ? `来源：${t.source}` : '来源：未标注',
      refId: t.id,
      sourceScore: score,
      sourceReasons: reasons,
      reasonsWithImpact
    })
  })

  caseInfo.locations.forEach(loc => {
    if (!loc.description.trim()) return
    const uncertain = loc.dateUncertain || !loc.dateFound
    const { score, reasons, reasonsWithImpact } = computeSourceScore('location', uncertain, loc.dateFound, {
      locConfirmed: loc.confirmed
    })
    items.push({
      id: uuidv4(),
      kind: 'location',
      sortKey: uncertain ? UNCERTAIN_SORT_KEY : loc.dateFound!,
      dateLabel: uncertain ? (loc.confirmed ? '地点已确认·时间待核' : '地点待确认') : loc.dateFound!,
      dateUncertain: uncertain,
      title: `📍 ${loc.description}${loc.confirmed ? '（已核实）' : ''}`,
      detail: loc.source || '（无来源标注）',
      meta: `时间状态：${uncertain ? '未标注/不确定' : loc.dateFound} · ${loc.confirmed ? '✅ 地点已核实' : '⚠️ 地点待核实'}`,
      refId: loc.id,
      sourceScore: score,
      sourceReasons: reasons,
      reasonsWithImpact
    })
  })

  caseInfo.parties.forEach(p => {
    if (!p.name.trim()) return
    const uncertain = p.dateUncertain || !p.dateFound
    const { score, reasons, reasonsWithImpact } = computeSourceScore('party', uncertain, p.dateFound, {})
    items.push({
      id: uuidv4(),
      kind: 'party',
      sortKey: uncertain ? UNCERTAIN_SORT_KEY : p.dateFound!,
      dateLabel: uncertain ? (p.contacted ? '已联系·时间待核' : '待联系') : p.dateFound!,
      dateUncertain: uncertain,
      title: `👤 ${p.name}${p.role ? `（${p.role}）` : ''}`,
      detail: p.source || '（无来源标注）',
      meta: `时间状态：${uncertain ? '未标注/不确定' : p.dateFound} · ${p.contacted ? '📞 已联系' : '📞 待联系'}`,
      refId: p.id,
      sourceScore: score,
      sourceReasons: reasons,
      reasonsWithImpact
    })
  })

  items.sort((a, b) => {
    if (a.sortKey === b.sortKey) {
      const order = { source: 0, text: 1, location: 2, party: 3 }
      return order[a.kind] - order[b.kind]
    }
    return a.sortKey < b.sortKey ? -1 : 1
  })

  return items
}

export function getSourceCandidates(timeline: TimelineItem[]): TimelineItem[] {
  return timeline
    .filter(t => t.kind === 'source' || t.kind === 'text')
    .filter(t => (t.sourceScore ?? 0) > 0)
    .sort((a, b) => (b.sourceScore ?? 0) - (a.sourceScore ?? 0))
}

// ========== 重写：核查清单生成器 ==========

export function generateChecklist(caseInfo: CaseInfo): Checklist {
  const earliestSources: ChecklistItem[] = []
  const repeatedClaims: ChecklistItem[] = []
  const unconfirmed: ChecklistItem[] = []
  const sourcesToContact: ChecklistItem[] = []

  // ---- 最早素材版本 ----
  const validSources = caseInfo.sources.filter(s => s.url.trim() || s.title.trim() || s.description.trim())

  if (validSources.length > 0) {
    const sorted = [...validSources].sort((a, b) => {
      const ak = a.dateUncertain ? UNCERTAIN_SORT_KEY : a.dateFound
      const bk = b.dateUncertain ? UNCERTAIN_SORT_KEY : b.dateFound
      return ak < bk ? -1 : 1
    })
    const earliest = sorted[0]

    if (!earliest.dateUncertain) {
      earliestSources.push({
        id: uuidv4(),
        content: `初步判断最早公开素材来自【${earliest.platform}】账号「${earliest.author || '匿名用户'}」，发布日期 ${earliest.dateFound}。${earliest.title ? `标题《${earliest.title}》。` : ''}${earliest.url ? `链接：${earliest.url}` : ''}`,
        checked: !!earliest.isEarliest,
        priority: 'urgent',
        note: '请通过平台后台、转发链条或与作者联系，确认该素材是否确为网络首发。'
      })
    } else {
      earliestSources.push({
        id: uuidv4(),
        content: `【${earliest.platform}】${earliest.title || '素材'}的发布时间标注为"不确定"，请优先核实其发布时间，判断是否为源头版本。`,
        checked: false,
        priority: 'urgent'
      })
    }

    if (sorted.length > 1) {
      const second = sorted[1]
      earliestSources.push({
        id: uuidv4(),
        content: `次早素材来自【${second.platform}】${second.author || '匿名用户'}，${second.dateUncertain ? '时间不确定' : '发布于 ' + second.dateFound}。需核实：其为独立拍摄还是从最早版本二次转发？是否有改动？`,
        checked: false,
        priority: 'important'
      })
    }

    const uncertainCount = sorted.filter(s => s.dateUncertain).length
    if (uncertainCount > 0) {
      earliestSources.push({
        id: uuidv4(),
        content: `有 ${uncertainCount} 条素材的发布时间不确定，请逐一确认其时间戳，避免把晚发版本误判为源头。`,
        checked: false,
        priority: 'urgent'
      })
    }

    earliestSources.push({
      id: uuidv4(),
      content: '核查微信/QQ群聊、朋友圈、贴吧、论坛等私域或半公开渠道，是否存在比以上更早的版本。',
      checked: false,
      priority: 'urgent',
      note: '公开平台首发 ≠ 全网首发，私域截图可能比公开视频早数小时。'
    })
  }

  // ---- 多次引用的说法（按quotedCount排序 + 内容接近合并） ----
  const validTexts = caseInfo.textEvidences.filter(t => t.content.trim())

  if (validTexts.length > 0) {
    const withQuotes = validTexts
      .map(t => ({
        id: t.id,
        text: t.content,
        count: typeof t.quotedCount === 'number' && t.quotedCount > 0 ? t.quotedCount : 1,
        source: t.source || '未标注来源'
      }))
      .sort((a, b) => b.count - a.count)

    const groups = findSimilarGroups(withQuotes.map(w => ({ id: w.id, text: w.text, extra: w.source })))

    groups.sort((a, b) => {
      const sa = a.items.reduce((acc, it) => {
        const src = withQuotes.find(w => w.id === it.id)
        return acc + (src?.count || 1)
      }, 0)
      const sb = b.items.reduce((acc, it) => {
        const src = withQuotes.find(w => w.id === it.id)
        return acc + (src?.count || 1)
      }, 0)
      return sb - sa
    })

    groups.forEach(group => {
      const totalQuotes = group.items.reduce((acc, it) => {
        const src = withQuotes.find(w => w.id === it.id)
        return acc + (src?.count || 1)
      }, 0)
      const versions = group.items.length
      const canonical = group.canonical.slice(0, 40) + (group.canonical.length > 40 ? '…' : '')

      const priority: ChecklistItem['priority'] = totalQuotes >= 5 || versions >= 3 ? 'urgent' : totalQuotes >= 2 || versions >= 2 ? 'important' : 'normal'

      if (versions > 1) {
        repeatedClaims.push({
          id: uuidv4(),
          content: `【核心说法·${versions} 种近似版本·累计被引用 ${totalQuotes} 次】"${canonical}" —— 请确认该说法的原始出处，不同版本之间的差异是谁改动的？`,
          checked: false,
          priority,
          note: `各版本分别来自：${group.items.map(it => {
            const src = withQuotes.find(w => w.id === it.id)
            return src?.source || '未标注'
          }).join('、')}`
        })
      } else {
        repeatedClaims.push({
          id: uuidv4(),
          content: `【被引用 ${totalQuotes} 次】"${canonical}" —— 请核实该说法的原始出处，是否有当事人、目击者或权威信源直接证实？`,
          checked: false,
          priority,
          note: `来源：${group.items.map(it => {
            const src = withQuotes.find(w => w.id === it.id)
            return src?.source || '未标注'
          }).join('、')}`
        })
      }
    })

    validTexts.forEach(t => {
      const c = t.content
      if ((c.includes('说') || c.includes('称') || c.includes('透露') || c.includes('表示')) && c.length >= 8) {
        repeatedClaims.push({
          id: uuidv4(),
          content: `【疑似转述】"${c.slice(0, 50)}${c.length > 50 ? '…' : ''}" —— 请核实：这是当事人/目击者的原话，还是转述者添加了主观判断？`,
          checked: false,
          priority: 'important'
        })
      }
    })
  }

  // ---- 未确认的时间与地点 ----
  caseInfo.locations.forEach(loc => {
    if (!loc.description.trim()) return
    if (!loc.confirmed) {
      unconfirmed.push({
        id: uuidv4(),
        content: `网传事件地点"${loc.description}"（来源：${loc.source || '未标注'}），是否与现场实际位置一致？`,
        checked: false,
        priority: 'urgent',
        note: '建议对照街景地图、标志性建筑，或联系当地社区、派出所确认。'
      })
    }
  })

  const sourceWithUncertainDate = caseInfo.sources.filter(s => (s.url.trim() || s.title.trim()) && s.dateUncertain).length
  const textWithUncertainDate = validTexts.filter(t => t.dateUncertain).length
  if (sourceWithUncertainDate + textWithUncertainDate > 0) {
    unconfirmed.push({
      id: uuidv4(),
      content: `有 ${sourceWithUncertainDate} 条视频素材和 ${textWithUncertainDate} 条文字证据的发布时间标记为"不确定"，请逐一核实准确时间。`,
      checked: false,
      priority: 'urgent'
    })
  }

  unconfirmed.push({
    id: uuidv4(),
    content: '事件发生的具体时间（精确到小时甚至分钟）是否已通过两个以上独立信源确认？各素材的时间戳是否一致？',
    checked: false,
    priority: 'urgent'
  })

  unconfirmed.push({
    id: uuidv4(),
    content: '素材中提及的当事人姓名、年龄、职业、身份等信息，是否已经公安机关或相关单位核实？',
    checked: false,
    priority: 'urgent'
  })

  unconfirmed.push({
    id: uuidv4(),
    content: '事件造成的伤亡人数、财产损失数字，是否已通过官方渠道确认？禁止采信网传未经证实的数字。',
    checked: false,
    priority: 'urgent'
  })

  // ---- 需要联系的来源 ----
  caseInfo.parties.forEach(p => {
    if (!p.name.trim()) return
    if (!p.contacted) {
      sourcesToContact.push({
        id: uuidv4(),
        content: `联系 ${p.name}${p.role ? `（${p.role}）` : ''}：获取其本人对事件的完整陈述，核实网上流传说法是否属实。`,
        checked: false,
        priority: 'urgent',
        note: `信息来源：${p.source || '未标注'}；联系前请确认对方身份，采访需表明记者身份与目的。`
      })
    }
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '联系属地公安机关宣传部门：核实事件是否已立案、调查进展、相关人员是否已被控制。',
    checked: false,
    priority: 'urgent'
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '联系事件发生地的区委/县委宣传部：获取官方通报口径，确认对外发布的统一信息。',
    checked: false,
    priority: 'urgent'
  })

  if (caseInfo.locations.some(l => l.description.trim())) {
    sourcesToContact.push({
      id: uuidv4(),
      content: '联系事件涉及街道/乡镇的社区工作人员或村委会：获取现场一手情况、基层处置进展。',
      checked: false,
      priority: 'important'
    })
  }

  sourcesToContact.push({
    id: uuidv4(),
    content: '联系当地 120 急救中心或卫健委：核实伤亡人数、送医医院、伤员救治进展。',
    checked: false,
    priority: 'important'
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '联系 119 / 应急管理部门：如涉及火灾、坍塌、泄漏等事故，核实官方救援处置信息。',
    checked: false,
    priority: 'important'
  })

  if (validSources.some(s => s.url.trim() || s.title.trim())) {
    sourcesToContact.push({
      id: uuidv4(),
      content: '联系首发素材的平台运营方：核实素材上传时间、原始版本、账号主体信息（配合公函调取）。',
      checked: false,
      priority: 'important'
    })
  }

  sourcesToContact.push({
    id: uuidv4(),
    content: '中央及省市级权威媒体交叉验证：新华社、人民日报、省市党报/卫视是否已发布相关公开报道。',
    checked: false,
    priority: 'normal'
  })

  return { earliestSources, repeatedClaims, unconfirmed, sourcesToContact }
}

// ========== 重写：采访提纲生成器 ==========

export function generateInterviewGuide(caseInfo: CaseInfo, checklist: Checklist | null): InterviewGuide {
  const confirmed: InterviewQuestion[] = []
  const pending: InterviewQuestion[] = []
  const misleading: InterviewQuestion[] = []

  // ---------- 事实已确认：全部转化为"向对方复核"的问句，不再混背景话术 ----------
  const confirmedTexts: string[] = []

  caseInfo.locations.forEach(loc => {
    if (loc.confirmed && loc.description.trim()) {
      confirmedTexts.push(`事件地点：${loc.description}（已核实）`)
    }
  })

  caseInfo.parties.forEach(p => {
    if (p.contacted && p.name.trim()) {
      confirmedTexts.push(`已联系 ${p.name}${p.role ? `（${p.role}）` : ''}`)
    }
  })

  const knownEarliest = caseInfo.sources
    .filter(s => (s.url.trim() || s.title.trim()) && s.isEarliest && !s.dateUncertain)
  knownEarliest.forEach(s => {
    confirmedTexts.push(`已确认最早公开素材：【${s.platform}】${s.title || '素材'}（${s.dateFound}，作者：${s.author || '匿名'}）`)
  })

  if (checklist) {
    const allChecked = [
      ...checklist.earliestSources.filter(i => i.checked),
      ...checklist.repeatedClaims.filter(i => i.checked),
      ...checklist.unconfirmed.filter(i => i.checked),
      ...checklist.sourcesToContact.filter(i => i.checked)
    ]
    allChecked.forEach(item => {
      confirmedTexts.push(`已核实：${item.content}`)
    })
  }

  confirmedTexts.forEach(text => {
    const q = toConfirmQuestion(text)
    if (!q) return
    confirmed.push({
      id: uuidv4(),
      content: q,
      category: 'confirmed',
      whoToAsk: '受访部门 / 当事人（确认已知事实）',
      note: '此条为向对方确认已核实信息，如对方未提及矛盾则无需展开。'
    })
  })

  // —— 空 confirmed 不填充任何未核实的背景话术，保持空列表让编辑知道先完成核查 ——
  // （兜底话术全部移到 pending 中）

  // ---------- 疑点待核实：严格对应核查清单未完成项，带上 checklistItemId 用于双向同步 ----------
  if (checklist) {
    checklist.unconfirmed.filter(i => !i.checked).forEach(item => {
      pending.push({
        id: uuidv4(),
        content: toQuestion(item.content, 'pending'),
        category: 'pending',
        whoToAsk: item.priority === 'urgent' ? '公安机关宣传部门 / 属地政府宣传部' : '社区工作人员 / 现场目击者 / 当事人',
        note: item.note,
        checklistItemId: item.id,
        checklistCategory: 'unconfirmed'
      })
    })

    checklist.earliestSources.filter(i => !i.checked).forEach(item => {
      pending.push({
        id: uuidv4(),
        content: toQuestion(item.content, 'pending'),
        category: 'pending',
        whoToAsk: '素材首发平台运营方 / 素材作者 / 网信部门',
        note: item.note,
        checklistItemId: item.id,
        checklistCategory: 'earliestSources'
      })
    })

    checklist.repeatedClaims.filter(i => !i.checked).forEach(item => {
      pending.push({
        id: uuidv4(),
        content: toQuestion(item.content, 'pending'),
        category: 'pending',
        whoToAsk: '当事人 / 目击者 / 最初发布该说法的来源',
        note: item.note,
        checklistItemId: item.id,
        checklistCategory: 'repeatedClaims'
      })
    })

    checklist.sourcesToContact.filter(i => !i.checked).forEach(item => {
      pending.push({
        id: uuidv4(),
        content: toQuestion(item.content, 'pending'),
        category: 'pending',
        whoToAsk: item.content.includes('公安') ? '公安机关宣传部门' :
                  item.content.includes('宣传') ? '属地宣传部' :
                  item.content.includes('120') || item.content.includes('卫健委') ? '卫健委/定点医院' :
                  item.content.includes('应急') || item.content.includes('119') ? '应急管理/消防部门' :
                  item.content.includes('平台') ? '相关平台运营方' :
                  '社区工作人员 / 现场目击者',
        note: item.note,
        checklistItemId: item.id,
        checklistCategory: 'sourcesToContact'
      })
    })
  }

  // 基础必问兜底问题（避免清单为空时无问题可用）——注意这些兜底问题没有对应 checklistItemId
  const basePending: Array<{ q: string; who: string; note?: string }> = [
    { q: '请按时间顺序介绍本次事件从发生到被公众关注的完整经过？', who: '权威部门 / 现场目击者' },
    { q: '本次事件的直接起因是什么？是否存在尚未披露的背景或矛盾？', who: '当事人 / 权威部门' },
    { q: '目前事件造成的人员伤亡、财产损失情况如何？是否有准确数字？', who: '卫健委 / 应急管理 / 公安机关', note: '数字必须来自权威渠道，不得以"网传约XX人"口径发布。' },
    { q: '目前相关部门采取了哪些处置措施？下一步工作安排是什么？', who: '公安机关 / 属地政府' },
    { q: '当事人及其家属目前的状态如何？是否愿意通过媒体公开回应？', who: '当事人家属 / 代理律师' }
  ]

  basePending.forEach(bp => {
    const already = pending.some(p => similarity(p.content, bp.q) >= 0.4)
    if (!already) {
      pending.push({
        id: uuidv4(),
        content: bp.q,
        category: 'pending',
        whoToAsk: bp.who,
        note: bp.note
      })
    }
  })

  // ---------- 容易引发误读：与核查清单未完成 + 通用敏感点对应，带上 checklistItemId ----------
  if (checklist) {
    checklist.repeatedClaims.filter(i => !i.checked).forEach(item => {
      const text = item.content
      if (text.includes('核心说法') || text.includes('引用') || text.includes('转述')) {
        misleading.push({
          id: uuidv4(),
          content: toQuestion(text, 'misleading'),
          category: 'misleading',
          whoToAsk: '权威部门 / 原始说法来源',
          note: '此说法在网络上被广泛传播，采访答复必须完整录音/留痕，避免断章取义。',
          checklistItemId: item.id,
          checklistCategory: 'repeatedClaims'
        })
      }
    })
  }

  const baseMisleading: Array<{ q: string; who: string; note?: string }> = [
    {
      q: '网传视频是否存在剪辑、拼接、加速、掐头去尾等二次加工情况？完整原始版本的内容是什么？',
      who: '平台运营方 / 视频取证专家',
      note: '如确认存在加工，请在报道中明确标注"网传视频经过二次编辑"，并附完整时间线。'
    },
    {
      q: '社交媒体上流传的"知情人士爆料""内部消息"等，官方是否核实过其来源真实性？',
      who: '权威部门 / 网信部门',
      note: '对未核实的匿名爆料，报道时不得冠以"据爆料"等暗示可信的措辞。'
    },
    {
      q: '是否存在当事人个人信息（姓名、住址、身份证号、家属信息）被网络曝光、人肉搜索的情况？相关部门将如何处置？',
      who: '网安部门 / 当事人',
      note: '即使信息已在网络流传，报道中仍应做化名/马赛克处理。'
    },
    {
      q: '对于网上将事件上升为地域、群体、阶层对立的言论，平台和监管部门采取了哪些措施？',
      who: '网信部门 / 平台运营方',
      note: '报道中不得引用或暗示此类对立观点，避免二次放大矛盾。'
    },
    {
      q: '本次报道在使用图片、视频、当事人姓名时，涉及未成年人、受害者、家属等是否应做隐私保护处理？',
      who: '编辑部法务 / 伦理委员会',
      note: '默认原则：未成年人、受害者、被侵权人均做匿名/像素化处理。'
    },
    {
      q: '报道标题拟定应如何既保证信息量，又避免"标题党"、过度渲染、情绪化表达？',
      who: '责任编辑 / 值班主编',
      note: '标题应准确、克制，不使用"震惊""惨不忍睹"等夸张词语。'
    }
  ]

  baseMisleading.forEach(bm => {
    const already = misleading.some(m => similarity(m.content, bm.q) >= 0.4)
    if (!already) {
      misleading.push({
        id: uuidv4(),
        content: bm.q,
        category: 'misleading',
        whoToAsk: bm.who,
        note: bm.note
      })
    }
  })

  return { confirmed, pending, misleading }
}

// ========== 从比对标注生成核查项与采访问题 ==========

const ANNOTATION_META: Record<
  CompareAnnotationType,
  { label: string; priority: ChecklistItem['priority']; whoToAsk: string; category: 'pending' | 'misleading' }
> = {
  editTraces: {
    label: '剪辑痕迹',
    priority: 'urgent',
    whoToAsk: '首发平台运营方 / 视频取证专家',
    category: 'misleading'
  },
  alteredPhrases: {
    label: '二次加工语句',
    priority: 'important',
    whoToAsk: '素材原作者 / 原始说法来源',
    category: 'pending'
  },
  marketingRewrites: {
    label: '营销号改写点',
    priority: 'important',
    whoToAsk: '相关账号运营方 / 平台审核部门',
    category: 'misleading'
  }
}

export function buildChecklistItemFromAnnotation(
  platform: string,
  author: string,
  type: CompareAnnotationType,
  text: string
): ChecklistItem {
  const meta = ANNOTATION_META[type]
  return {
    id: uuidv4(),
    content: `【素材比对·${meta.label}】来自【${platform}】${author || '匿名用户'}的素材中标注："${text}"。请核实该标注内容是否属实，是否影响素材可信度。`,
    checked: false,
    priority: meta.priority,
    note: `采访对象建议：${meta.whoToAsk}`
  }
}

export function buildInterviewQuestionFromAnnotation(
  platform: string,
  author: string,
  type: CompareAnnotationType,
  text: string
): InterviewQuestion {
  const meta = ANNOTATION_META[type]
  const statement = `网传【${platform}】${author || '匿名用户'}发布的素材中，${meta.label}标注为"${text}"，请核实其真实性与原始情况`
  return {
    id: uuidv4(),
    content: toQuestion(statement, meta.category),
    category: meta.category,
    whoToAsk: meta.whoToAsk,
    note: `该问题来自素材比对中的${meta.label}标注。`
  }
}

export function createEmptyCompareMaterial(): CompareMaterial {
  return {
    id: uuidv4(),
    sourceUrl: '',
    platform: '抖音',
    title: '',
    caption: '',
    uploadDate: new Date().toISOString().slice(0, 10),
    author: '',
    videoNote: '',
    titleNote: '',
    captionNote: '',
    editTraces: [],
    alteredPhrases: [],
    marketingRewrites: []
  }
}

export function analyzeDifferences(materials: CompareMaterial[]): string[] {
  const warnings: string[] = []

  if (materials.length < 2) return warnings

  const filled = materials.filter(m => m.sourceUrl || m.title || m.caption)
  if (filled.length < 2) return warnings

  const titles = filled.map(m => m.title).filter(Boolean)
  const uniqueTitles = new Set(titles.map(t => normalizeText(t)))

  if (uniqueTitles.size > 1) {
    warnings.push(`标题存在 ${uniqueTitles.size} 种不同版本，建议对照原文核实最原始的标题写法。`)
  }

  const captions = filled.map(m => m.caption).filter(Boolean)
  if (captions.length >= 2) {
    const sim = similarity(captions[0], captions[captions.length - 1])
    if (sim < 0.5 && sim > 0) {
      warnings.push('不同平台的配文差异较大，请确认是否有人在传播过程中修改了文字描述。')
    }
  }

  const dates = filled
    .map(m => m.uploadDate)
    .filter(Boolean)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())

  if (dates.length >= 2) {
    const first = dates[0]
    const last = dates[dates.length - 1]
    const diffDays = Math.ceil(
      (new Date(last).getTime() - new Date(first).getTime()) / (1000 * 60 * 60 * 24)
    )
    if (diffDays > 0) {
      warnings.push(`最早素材发布于 ${first}，最晚发布于 ${last}，时间跨度 ${diffDays} 天。警惕"旧闻新发"。`)
    }
  }

  filled.forEach(m => {
    if (m.editTraces.length > 0) {
      warnings.push(`【${m.platform} ${m.author || '匿名'}】标注了 ${m.editTraces.length} 处剪辑痕迹，建议追问原始版本。`)
    }
    if (m.alteredPhrases.length > 0) {
      warnings.push(`【${m.platform} ${m.author || '匿名'}】标注了 ${m.alteredPhrases.length} 处二次加工语句。`)
    }
    if (m.marketingRewrites.length > 0) {
      warnings.push(`【${m.platform} ${m.author || '匿名'}】标注了 ${m.marketingRewrites.length} 处营销号改写点。`)
    }
  })

  return warnings
}
