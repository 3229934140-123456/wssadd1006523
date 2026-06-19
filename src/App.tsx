import { useState, useCallback, useMemo } from 'react'
import type {
  CaseInfo,
  Checklist,
  CompareMaterial,
  InterviewGuide,
  CompareAnnotationType,
  TabKey,
  NewLead,
  AssignedTask,
  TaskTargetType,
  TextEvidence,
  LocationInfo
} from './types'
import { useLocalStorage } from './hooks/useStorage'
import {
  createEmptyCase,
  generateChecklist,
  generateInterviewGuide,
  createEmptyCompareMaterial,
  buildChecklistItemFromAnnotation,
  buildInterviewQuestionFromAnnotation,
  buildTimeline,
  createEmptySource,
  createEmptyTextEvidence,
  createEmptyLocation,
  similarity
} from './utils/generator'
import { v4 as uuidv4 } from 'uuid'
import CaseWindow from './components/CaseWindow'
import CompareWindow from './components/CompareWindow'
import InterviewWindow from './components/InterviewWindow'
import ReviewWindow from './components/ReviewWindow'
import './App.css'

const TABS: { key: TabKey; label: string; icon: string; desc: string }[] = [
  { key: 'case', label: '案件核查', icon: '🔍', desc: '录入信息 · 生成核查清单' },
  { key: 'compare', label: '素材比对', icon: '⚖️', desc: '多平台并排 · 标注加工痕迹' },
  { key: 'interview', label: '采访提纲', icon: '📋', desc: '分类问题 · 结构化准备' },
  { key: 'review', label: '案件复盘', icon: '📊', desc: '全局进度 · 未完成风险优先' }
]

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('case')
  const [caseInfo, setCaseInfo] = useLocalStorage<CaseInfo | null>('hta_case', null)
  const [checklist, setChecklist] = useLocalStorage<Checklist | null>('hta_checklist', null)
  const [compareMaterials, setCompareMaterials] = useLocalStorage<CompareMaterial[]>(
    'hta_compare',
    [createEmptyCompareMaterial(), createEmptyCompareMaterial()]
  )
  const [interviewGuide, setInterviewGuide] = useLocalStorage<InterviewGuide | null>(
    'hta_interview',
    null
  )
  const [assignedTasks, setAssignedTasks] = useLocalStorage<AssignedTask[]>(
    'hta_tasks',
    []
  )
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }, [])

  const handleCaseUpdate = (updated: CaseInfo) => {
    const now = new Date().toISOString()
    setCaseInfo({ ...updated, updatedAt: now })
  }

  const handleGenerateChecklist = () => {
    if (!caseInfo) {
      showToast('请先填写案件基本信息')
      return
    }
    const newChecklist = generateChecklist(caseInfo)
    setChecklist(newChecklist)
    showToast('核查清单已生成！')
  }

  const handleGenerateInterview = () => {
    if (!caseInfo) {
      showToast('请先填写案件基本信息')
      return
    }
    const guide = generateInterviewGuide(caseInfo, checklist)
    setInterviewGuide(guide)
    showToast('采访提纲已生成！')
  }

  const handleAddAnnotationToChecklist = (
    platform: string,
    author: string,
    type: CompareAnnotationType,
    text: string
  ) => {
    const item = buildChecklistItemFromAnnotation(platform, author, type, text)
    const category: keyof Checklist =
      type === 'editTraces' ? 'unconfirmed' : type === 'alteredPhrases' ? 'repeatedClaims' : 'repeatedClaims'
    if (!checklist) {
      setChecklist({
        earliestSources: [],
        repeatedClaims: category === 'repeatedClaims' ? [item] : [],
        unconfirmed: category === 'unconfirmed' ? [item] : [],
        sourcesToContact: []
      })
    } else {
      setChecklist({
        ...checklist,
        [category]: [...checklist[category], item]
      })
    }
  }

  const handleAddAnnotationToInterview = (
    platform: string,
    author: string,
    type: CompareAnnotationType,
    text: string
  ) => {
    const q = buildInterviewQuestionFromAnnotation(platform, author, type, text)
    if (!interviewGuide) {
      setInterviewGuide({
        confirmed: [],
        pending: q.category === 'pending' ? [q] : [],
        misleading: q.category === 'misleading' ? [q] : []
      })
    } else {
      setInterviewGuide({
        ...interviewGuide,
        [q.category]: [...interviewGuide[q.category], q]
      })
    }
  }

  const handleMarkChecklistItemDone = (
    category: keyof Checklist,
    itemId: string,
    done: boolean
  ) => {
    if (!checklist) return
    setChecklist({
      ...checklist,
      [category]: checklist[category].map(item =>
        item.id === itemId ? { ...item, checked: done } : item
      )
    })
  }

  const handleImportNewLead = (lead: NewLead) => {
    if (!caseInfo) return
    const now = new Date().toISOString().slice(0, 10)

    if (lead.kind === 'location') {
      const similar = findSimilarLocations(lead.content)
      if (similar.length > 0) {
        showToast(`⚠️ 发现 ${similar.length} 条相似地点，请到案件核查页选择合并或保留`)
      }
      setCaseInfo({
        ...caseInfo,
        locations: [...caseInfo.locations, {
          id: lead.id,
          description: lead.content,
          confirmed: false,
          source: '采访中新线索',
          dateFound: '',
          dateUncertain: true,
          fromInterview: true
        }]
      })
    } else if (lead.kind === 'time' || lead.kind === 'claim') {
      const similar = findSimilarClaims(lead.content)
      if (similar.length > 0) {
        showToast(`⚠️ 发现 ${similar.length} 条相似说法，请到案件核查页选择合并或保留`)
      }
      setCaseInfo({
        ...caseInfo,
        textEvidences: [...caseInfo.textEvidences, {
          id: lead.id,
          content: lead.content,
          source: '采访中新线索',
          dateFound: lead.kind === 'time' ? now : '',
          dateUncertain: true,
          quotedCount: 1,
          fromInterview: true
        }]
      })
    } else {
      const similar = findSimilarSources(lead.content)
      if (similar.length > 0) {
        showToast(`⚠️ 发现 ${similar.length} 条相似素材，请到案件核查页选择合并或保留`)
      }
      setCaseInfo({
        ...caseInfo,
        sources: [...caseInfo.sources, {
          id: lead.id,
          url: '',
          platform: '待补充',
          dateFound: now,
          title: lead.content,
          author: '待补充',
          description: '由采访中新线索导入',
          dateUncertain: true,
          fromInterview: true as unknown as undefined
        }]
      })
    }
  }

  const findSimilarLocations = (text: string) => {
    if (!caseInfo) return []
    return caseInfo.locations.filter(l => similarity(l.description, text) >= 0.4)
  }

  const findSimilarClaims = (text: string) => {
    if (!caseInfo) return []
    return caseInfo.textEvidences.filter(t => similarity(t.content, text) >= 0.4)
  }

  const findSimilarSources = (text: string) => {
    if (!caseInfo) return []
    return caseInfo.sources.filter(s => similarity(s.title || s.url, text) >= 0.4)
  }

  const mergeLeadToExisting = (leadId: string, targetType: 'location' | 'text' | 'source', targetId: string) => {
    if (!caseInfo) return
    const lead = caseInfo.textEvidences.find(t => t.id === leadId && t.fromInterview)
      || caseInfo.locations.find(l => l.id === leadId && l.fromInterview)
      || caseInfo.sources.find(s => s.id === leadId && (s as unknown as { fromInterview?: boolean }).fromInterview)
    if (!lead) {
      showToast('未找到待合并的新线索')
      return
    }

    if (targetType === 'text') {
      setCaseInfo({
        ...caseInfo,
        textEvidences: caseInfo.textEvidences.map(t => t.id === targetId
          ? { ...t, content: `${t.content}\n[采访补充] ${(lead as TextEvidence).content}`, quotedCount: (t.quotedCount || 1) + 1 }
          : t
        ).filter(t => t.id !== leadId)
      })
    } else if (targetType === 'location') {
      setCaseInfo({
        ...caseInfo,
        locations: caseInfo.locations.map(l => l.id === targetId
          ? { ...l, description: `${l.description}；采访补充：${(lead as LocationInfo).description}` }
          : l
        ).filter(l => l.id !== leadId)
      })
    }
    showToast('✅ 已合并到现有条目')
  }

  const keepLeadAsNew = (leadId: string) => {
    showToast('已保留为新条目')
  }

  const [exportDialogOpen, setExportDialogOpen] = useState(false)

  const handleExport = () => {
    if (!caseInfo) {
      showToast('请先录入案件信息')
      return
    }
    setExportDialogOpen(true)
  }

  const doExport = async (format: 'pre-meeting' | 'pre-publication' | 'json') => {
    const exportData = {
      caseInfo,
      checklist,
      compareMaterials,
      interviewGuide,
      assignedTasks,
      exportedAt: new Date().toISOString(),
      format
    }

    if (window.electronAPI?.exportReport) {
      const result = await window.electronAPI.exportReport(exportData)
      if (result.success && result.path) {
        showToast(`报告已导出：${result.path}`)
      } else if (result.error) {
        showToast(`导出失败：${result.error}`)
      }
    } else {
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `核查报告_${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      showToast('报告已下载到本地')
    }
    setExportDialogOpen(false)
  }

  const handleResetAll = () => {
    if (confirm('确定要清空所有数据吗？此操作不可撤销。')) {
      setCaseInfo(null)
      setChecklist(null)
      setCompareMaterials([createEmptyCompareMaterial(), createEmptyCompareMaterial()])
      setInterviewGuide(null)
      showToast('已清空所有数据')
    }
  }

  const handleNewCase = () => {
    if (caseInfo && !confirm('当前案件尚未导出，确定要新建案件吗？')) {
      return
    }
    const newCase = createEmptyCase()
    setCaseInfo(newCase)
    setChecklist(null)
    setCompareMaterials([createEmptyCompareMaterial(), createEmptyCompareMaterial()])
    setInterviewGuide(null)
    showToast('已创建新案件')
    setActiveTab('case')
  }

  const caseTitle = caseInfo?.title?.trim() || '未命名案件'

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="header-left">
          <div className="logo">
            <span className="logo-icon">📡</span>
            <div>
              <h1>热点溯源助手</h1>
              <p className="subtitle">地方媒体编辑部事实核查工具</p>
            </div>
          </div>
          <div className="case-badge">
            <span className="badge-label">当前案件</span>
            <span className="badge-title" title={caseTitle}>{caseTitle}</span>
          </div>
        </div>
        <div className="header-right">
          <button className="btn btn-ghost" onClick={handleNewCase}>
            <span>📄</span> 新建案件
          </button>
          <button className="btn btn-ghost" onClick={handleResetAll}>
            <span>🗑️</span> 清空数据
          </button>
          <button className="btn btn-primary" onClick={handleExport}>
            <span>📤</span> 导出报告
          </button>
        </div>
      </header>

      <nav className="tab-nav">
        {TABS.map(tab => (
          <button
            key={tab.key}
            className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <span className="tab-icon">{tab.icon}</span>
            <div className="tab-text">
              <span className="tab-label">{tab.label}</span>
              <span className="tab-desc">{tab.desc}</span>
            </div>
            {activeTab === tab.key && <div className="tab-indicator" />}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {activeTab === 'case' && (
          <CaseWindow
            caseInfo={caseInfo}
            checklist={checklist}
            onCaseUpdate={handleCaseUpdate}
            onChecklistChange={setChecklist}
            onGenerate={handleGenerateChecklist}
            onShowToast={showToast}
            onCreateCase={() => {
              if (!caseInfo) {
                setCaseInfo(createEmptyCase())
              }
            }}
            timeline={caseInfo ? buildTimeline(caseInfo, compareMaterials, checklist) : []}
            onMergeLead={mergeLeadToExisting}
            onKeepLead={keepLeadAsNew}
          />
        )}
        {activeTab === 'compare' && (
          <CompareWindow
            materials={compareMaterials}
            onMaterialsChange={setCompareMaterials}
            onShowToast={showToast}
            onAddToChecklist={handleAddAnnotationToChecklist}
            onAddToInterview={handleAddAnnotationToInterview}
          />
        )}
        {activeTab === 'interview' && (
          <InterviewWindow
            caseInfo={caseInfo}
            checklist={checklist}
            interviewGuide={interviewGuide}
            onGuideChange={setInterviewGuide}
            onGenerate={handleGenerateInterview}
            onShowToast={showToast}
            onMarkChecklistItemDone={handleMarkChecklistItemDone}
            onImportNewLead={handleImportNewLead}
          />
        )}
        {activeTab === 'review' && (
          <ReviewWindow
            caseInfo={caseInfo}
            checklist={checklist}
            compareMaterials={compareMaterials}
            interviewGuide={interviewGuide}
            timeline={caseInfo ? buildTimeline(caseInfo, compareMaterials, checklist) : []}
            assignedTasks={assignedTasks}
            onShowToast={showToast}
            onJumpToTab={(tab) => setActiveTab(tab)}
            onAddTask={(task) => setAssignedTasks([...assignedTasks, task])}
            onUpdateTask={(id, updates) => setAssignedTasks(assignedTasks.map(t => t.id === id ? { ...t, ...updates } : t))}
            onDeleteTask={(id) => setAssignedTasks(assignedTasks.filter(t => t.id !== id))}
          />
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-left">
          <span className="warn-badge">⚠️</span>
          <span>本工具仅协助整理核查流程，<strong>不替代记者的独立调查与判断</strong>。所有信息请务必完成实地核查后方可发布。</span>
        </div>
        <div className="footer-right">
          v1.0.0 · 内部使用
        </div>
      </footer>

      {exportDialogOpen && (
        <div className="modal-overlay" onClick={() => setExportDialogOpen(false)}>
          <div className="modal-dialog" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>📤 导出报告</h3>
              <button className="btn-close" onClick={() => setExportDialogOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              <p>请选择导出格式：</p>
              <div className="export-options">
                <button className="export-option" onClick={() => doExport('pre-meeting')}>
                  <div className="export-icon">📞</div>
                  <div className="export-info">
                    <div className="export-title">会前简报</div>
                    <div className="export-desc">突出待办事项、分工安排、未完成风险，用于编辑会前讨论</div>
                  </div>
                </button>
                <button className="export-option" onClick={() => doExport('pre-publication')}>
                  <div className="export-icon">📰</div>
                  <div className="export-info">
                    <div className="export-title">发稿前核查说明</div>
                    <div className="export-desc">突出可写事实、不能写的内容、核查过程，用于发稿前终审</div>
                  </div>
                </button>
                <button className="export-option" onClick={() => doExport('json')}>
                  <div className="export-icon">📁</div>
                  <div className="export-info">
                    <div className="export-title">原始数据（JSON）</div>
                    <div className="export-desc">包含所有录入数据，可备份或二次处理</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-container">
          <div className="toast">{toast}</div>
        </div>
      )}
    </div>
  )
}
