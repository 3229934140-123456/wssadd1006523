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
  CompareMaterial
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
    confidence: 'medium'
  }
}

export function createEmptyTextEvidence(): TextEvidence {
  return {
    id: uuidv4(),
    content: '',
    source: '',
    dateFound: new Date().toISOString().slice(0, 10),
    quotedCount: 0
  }
}

export function createEmptyLocation(): LocationInfo {
  return {
    id: uuidv4(),
    description: '',
    confirmed: false,
    source: ''
  }
}

export function createEmptyParty(): PartyInfo {
  return {
    id: uuidv4(),
    name: '',
    role: '',
    source: '',
    contacted: false
  }
}

export function generateChecklist(caseInfo: CaseInfo): Checklist {
  const earliestSources: ChecklistItem[] = []
  const repeatedClaims: ChecklistItem[] = []
  const unconfirmed: ChecklistItem[] = []
  const sourcesToContact: ChecklistItem[] = []

  if (caseInfo.sources.length > 0) {
    const sorted = [...caseInfo.sources].sort((a, b) => 
      new Date(a.dateFound).getTime() - new Date(b.dateFound).getTime()
    )
    const earliest = sorted[0]
    earliestSources.push({
      id: uuidv4(),
      content: `最早素材来自【${earliest.platform}】${earliest.author || '匿名用户'}，发布于 ${earliest.dateFound}。标题：${earliest.title || '（无标题）'}。链接：${earliest.url || '（未填写）'}`,
      checked: earliest.isEarliest || false,
      priority: 'urgent'
    })

    if (sorted.length > 1) {
      const second = sorted[1]
      earliestSources.push({
        id: uuidv4(),
        content: `次早素材来自【${second.platform}】${second.author || '匿名用户'}，发布于 ${second.dateFound}。需确认是否为独立信源或二次转发。`,
        checked: false,
        priority: 'important'
      })
    }

    earliestSources.push({
      id: uuidv4(),
      content: '是否存在比以上更早的微信/QQ群聊截图、朋友圈记录？需核实消息在私域流量中的首发时间。',
      checked: false,
      priority: 'urgent'
    })
  } else {
    earliestSources.push({
      id: uuidv4(),
      content: '尚未录入任何视频/素材链接，请先在"案件信息"中添加素材来源。',
      checked: false,
      priority: 'urgent'
    })
  }

  const claimMap = new Map<string, number>()
  caseInfo.textEvidences.forEach(t => {
    const key = t.content.slice(0, 30)
    claimMap.set(key, (claimMap.get(key) || 0) + 1)
  })

  if (claimMap.size > 0) {
    Array.from(claimMap.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([content, count]) => {
        repeatedClaims.push({
          id: uuidv4(),
          content: `"${content}..." —— 被引用 ${count} 次。需核实该说法的原始出处，是否有权威来源支持。`,
          checked: count >= 3,
          priority: count >= 3 ? 'urgent' : 'important'
        })
      })
  }

  caseInfo.textEvidences.forEach(t => {
    if (t.content.includes('说') || t.content.includes('称') || t.content.includes('透露')) {
      repeatedClaims.push({
        id: uuidv4(),
        content: `【疑似转述】"${t.content.slice(0, 40)}" —— 需确认：这是当事人原话、现场目击者描述，还是转述者的加工版本？`,
        checked: false,
        priority: 'important'
      })
    }
  })

  caseInfo.locations.forEach(loc => {
    if (!loc.confirmed) {
      unconfirmed.push({
        id: uuidv4(),
        content: `地点描述"${loc.description}"来源：${loc.source || '未标注'}。需通过地图核对、联系当地派出所或街道办确认具体位置。`,
        checked: false,
        priority: 'urgent',
        note: '建议查找街景图、标志性建筑，或联系当地社区工作人员现场确认。'
      })
    }
  })

  unconfirmed.push({
    id: uuidv4(),
    content: '事件发生的具体时间（精确到小时）是否确认？不同素材中的时间戳是否一致？',
    checked: false,
    priority: 'urgent'
  })

  unconfirmed.push({
    id: uuidv4(),
    content: '素材中提到的人物姓名、年龄、身份等信息是否经过官方渠道核实？',
    checked: false,
    priority: 'urgent'
  })

  caseInfo.parties.forEach(p => {
    if (!p.contacted) {
      sourcesToContact.push({
        id: uuidv4(),
        content: `【当事人】${p.name}（${p.role}）—— 信息来源：${p.source || '未标注'}。联系方式获取途径：户籍查询/单位/社区。`,
        checked: false,
        priority: 'urgent'
      })
    }
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '【属地公安机关】联系当地派出所或公安局宣传科，核实事件是否已立案、初步调查结论。',
    checked: false,
    priority: 'urgent'
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '【属地政府宣传部门】联系事件发生地的区委/县委宣传部，获取官方通报进展。',
    checked: false,
    priority: 'urgent'
  })

  if (caseInfo.locations.length > 0) {
    sourcesToContact.push({
      id: uuidv4(),
      content: `【基层社区】联系事件涉及街道/乡镇的社区工作人员或村委会，了解现场情况。`,
      checked: false,
      priority: 'important'
    })
  }

  sourcesToContact.push({
    id: uuidv4(),
    content: '【120/急救中心】核实是否有人员伤亡、送医情况、伤员当前状态。',
    checked: false,
    priority: 'important'
  })

  sourcesToContact.push({
    id: uuidv4(),
    content: '【权威信源交叉验证】是否有新华社、人民日报等中央媒体或省市级官方媒体的公开报道可以佐证？',
    checked: false,
    priority: 'normal'
  })

  return { earliestSources, repeatedClaims, unconfirmed, sourcesToContact }
}

export function generateInterviewGuide(caseInfo: CaseInfo, checklist: Checklist | null): InterviewGuide {
  const confirmed: InterviewQuestion[] = []
  const pending: InterviewQuestion[] = []
  const misleading: InterviewQuestion[] = []

  confirmed.push({
    id: uuidv4(),
    content: '事件的基本情况：时间、地点、涉及人员（从已核实的官方渠道获取的信息作为背景）',
    category: 'confirmed',
    whoToAsk: '官方通报/权威信源'
  })

  if (caseInfo.sources.length > 0) {
    const sorted = [...caseInfo.sources].sort((a, b) => 
      new Date(a.dateFound).getTime() - new Date(b.dateFound).getTime()
    )
    confirmed.push({
      id: uuidv4(),
      content: `最早可追溯的公开素材发布时间：${sorted[0].dateFound}，平台：${sorted[0].platform}`,
      category: 'confirmed',
      whoToAsk: '编辑核查记录'
    })
  }

  checklist?.unconfirmed.forEach(item => {
    pending.push({
      id: uuidv4(),
      content: item.content,
      category: 'pending',
      whoToAsk: item.priority === 'urgent' ? '公安机关/宣传部门' : '属地社区/现场目击者',
      note: item.note
    })
  })

  checklist?.earliestSources.forEach(item => {
    if (!item.checked) {
      pending.push({
        id: uuidv4(),
        content: `追溯素材源头：${item.content}`,
        category: 'pending',
        whoToAsk: '原作者/平台运营方'
      })
    }
  })

  pending.push({
    id: uuidv4(),
    content: '事件起因：直接导火索是什么？背后是否有长期矛盾或背景原因？',
    category: 'pending',
    whoToAsk: '当事人/现场目击者/知情人士'
  })

  pending.push({
    id: uuidv4(),
    content: '事件经过：按时间线还原事发全过程，每个关键节点都需要至少两个独立信源交叉验证。',
    category: 'pending',
    whoToAsk: '多方交叉验证'
  })

  pending.push({
    id: uuidv4(),
    content: '人员伤亡情况：死亡/受伤人数、伤者情况、救治进展（以医院或官方通报为准，不采信网传数字）。',
    category: 'pending',
    whoToAsk: '卫健委/医院/120急救中心'
  })

  pending.push({
    id: uuidv4(),
    content: '财产损失情况：房屋、车辆、公共设施等受损情况（官方评估或现场核实）。',
    category: 'pending',
    whoToAsk: '应急管理部门/保险公司/现场核实'
  })

  pending.push({
    id: uuidv4(),
    content: '官方处置进展：警方是否介入、是否控制相关人员、调查到哪个阶段？',
    category: 'pending',
    whoToAsk: '公安机关宣传部门'
  })

  pending.push({
    id: uuidv4(),
    content: '当事人的完整陈述：是否愿意接受采访？是否有录音或书面声明？',
    category: 'pending',
    whoToAsk: '当事人及其家属/代理律师'
  })

  misleading.push({
    id: uuidv4(),
    content: '网传视频是否完整？是否存在掐头去尾、拼接剪辑的情况？发布者的动机是什么？',
    category: 'misleading',
    whoToAsk: '视频取证专家/平台后台数据'
  })

  misleading.push({
    id: uuidv4(),
    content: '社交媒体上流传的"知情人士爆料"是否有真实身份？是否为营销号吸睛手段？',
    category: 'misleading',
    whoToAsk: '账号运营方/平台审核'
  })

  misleading.push({
    id: uuidv4(),
    content: '事件相关人员的个人隐私信息（身份证号、住址、家属信息等）是否被网络泄露？是否涉及人肉搜索？',
    category: 'misleading',
    whoToAsk: '当事人/网警部门'
  })

  misleading.push({
    id: uuidv4(),
    content: '是否有将个别事件上升为群体对立、地域歧视、阶层矛盾的言论？是否存在恶意带节奏的账号？',
    category: 'misleading',
    whoToAsk: '舆情监测/网安部门'
  })

  misleading.push({
    id: uuidv4(),
    content: '报道中涉及的未成年人、受害者家属等是否需要进行马赛克、化名等隐私保护处理？',
    category: 'misleading',
    whoToAsk: '编辑部法务/伦理委员会'
  })

  misleading.push({
    id: uuidv4(),
    content: '是否存在"标题党"风险？标题是否准确反映正文内容，是否有过度渲染、夸大其词的表述？',
    category: 'misleading',
    whoToAsk: '责任编辑/值班主编'
  })

  return { confirmed, pending, misleading }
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

  const titles = materials.map(m => m.title).filter(Boolean)
  const uniqueTitles = new Set(titles.map(t => t.replace(/\s/g, '')))
  
  if (uniqueTitles.size > 1) {
    warnings.push(`标题存在 ${uniqueTitles.size} 种不同版本，建议核实原始标题。`)
  }

  const dates = materials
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
      warnings.push(`最早素材发布于 ${first}，最晚发布于 ${last}，时间跨度 ${diffDays} 天。注意是否存在"旧闻新发"。`)
    }
  }

  materials.forEach(m => {
    if (m.editTraces.length > 0) {
      warnings.push(`【${m.platform} ${m.author || '匿名'}】标注了 ${m.editTraces.length} 处剪辑痕迹，需重点关注。`)
    }
    if (m.marketingRewrites.length > 0) {
      warnings.push(`【${m.platform} ${m.author || '匿名'}】标注了 ${m.marketingRewrites.length} 处营销号改写点。`)
    }
  })

  return warnings
}
