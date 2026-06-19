import { useState } from 'react'
import type { CaseInfo, Checklist, InterviewGuide, InterviewQuestion, NewLead } from '../types'
import { v4 as uuidv4 } from 'uuid'

interface Props {
  caseInfo: CaseInfo | null
  checklist: Checklist | null
  interviewGuide: InterviewGuide | null
  onGuideChange: (g: InterviewGuide | null) => void
  onGenerate: () => void
  onShowToast: (msg: string) => void
  onMarkChecklistItemDone: (category: keyof Checklist, itemId: string, done: boolean) => void
  onImportNewLead: (lead: NewLead) => void
}

type CategoryKey = 'confirmed' | 'pending' | 'misleading'

const CATEGORY_META: Record<
  CategoryKey,
  { label: string; icon: string; color: string; desc: string; hint: string }
> = {
  confirmed: {
    label: '事实已确认',
    icon: '✅',
    color: 'green',
    desc: '已通过官方渠道或多信源交叉验证的信息',
    hint: '此类问题作为采访背景，用于引入话题、确认上下文'
  },
  pending: {
    label: '疑点待核实',
    icon: '❓',
    color: 'orange',
    desc: '网传但尚无权威结论、需要向相关方求证的关键问题',
    hint: '此类问题是采访核心，必须得到明确答复，不可用"据说""网传"代替'
  },
  misleading: {
    label: '容易引发误读',
    icon: '⚠️',
    color: 'red',
    desc: '容易被误解、放大、引发二次舆情的敏感问题',
    hint: '此类问题需谨慎措辞，报道时必须附上必要的解释说明，避免标题党'
  }
}

export default function InterviewWindow({
  caseInfo,
  checklist,
  interviewGuide,
  onGuideChange,
  onGenerate,
  onShowToast,
  onMarkChecklistItemDone,
  onImportNewLead
}: Props) {
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('pending')
  const [newQuestion, setNewQuestion] = useState('')
  const [newWhoToAsk, setNewWhoToAsk] = useState('')
  const [expandedRefs, setExpandedRefs] = useState<Set<string>>(new Set())
  const [expandedAnswers, setExpandedAnswers] = useState<Set<string>>(new Set())
  const [newLeadInputs, setNewLeadInputs] = useState<Record<string, { kind: NewLead['kind']; content: string }>>({})

  const toggleRef = (qid: string) => {
    setExpandedRefs(prev => {
      const n = new Set(prev)
      if (n.has(qid)) n.delete(qid); else n.add(qid)
      return n
    })
  }

  const toggleAnswer = (qid: string) => {
    setExpandedAnswers(prev => {
      const n = new Set(prev)
      if (n.has(qid)) n.delete(qid); else n.add(qid)
      return n
    })
  }

  const addNewLeadToQuestion = (qid: string) => {
    const input = newLeadInputs[qid]
    if (!input || !input.content.trim()) return
    const lead: NewLead = { id: uuidv4(), kind: input.kind, content: input.content.trim(), imported: false }
    const q = findQuestionById(qid)
    if (!q) return
    const existing = q.newLeads || []
    updateQuestion(qid, { newLeads: [...existing, lead] })
    setNewLeadInputs(prev => {
      const n = { ...prev }
      delete n[qid]
      return n
    })
  }

  const importLead = (qid: string, leadId: string) => {
    const q = findQuestionById(qid)
    if (!q || !q.newLeads) return
    const lead = q.newLeads.find(l => l.id === leadId)
    if (!lead || lead.imported) return
    onImportNewLead(lead)
    updateQuestion(qid, {
      newLeads: q.newLeads.map(l => l.id === leadId ? { ...l, imported: true } : l)
    })
    onShowToast(`✅ 新线索已导入案件核查（${lead.kind === 'time' ? '时间' : lead.kind === 'location' ? '地点' : lead.kind === 'claim' ? '说法' : '素材'}）`)
  }

  const findLinkedChecklistItem = (q: InterviewQuestion) => {
    if (!q.checklistItemId || !q.checklistCategory || !checklist) return null
    return checklist[q.checklistCategory].find(i => i.id === q.checklistItemId) || null
  }

  const findQuestionById = (qid: string): InterviewQuestion | null => {
    if (!interviewGuide) return null
    return interviewGuide.confirmed.find(q => q.id === qid)
      || interviewGuide.pending.find(q => q.id === qid)
      || interviewGuide.misleading.find(q => q.id === qid)
      || null
  }

  const toggleAskedAndSync = (q: InterviewQuestion) => {
    const nextClear = !q.askedAndClear
    updateQuestion(q.id, { askedAndClear: nextClear })
    if (q.checklistItemId && q.checklistCategory) {
      onMarkChecklistItemDone(q.checklistCategory, q.checklistItemId, nextClear)
    }
    onShowToast(nextClear ? '✅ 已标记问清楚，核查清单已同步完成' : '↩️ 已取消标记')
  }

  const ensureGuide = (): InterviewGuide => {
    if (!interviewGuide) {
      return { confirmed: [], pending: [], misleading: [] }
    }
    return interviewGuide
  }

  const addQuestion = () => {
    const text = newQuestion.trim()
    if (!text) return
    const question: InterviewQuestion = {
      id: uuidv4(),
      content: text,
      category: activeCategory,
      whoToAsk: newWhoToAsk.trim() || '待定'
    }
    const guide = ensureGuide()
    const updated: InterviewGuide = {
      ...guide,
      [activeCategory]: [...guide[activeCategory], question]
    }
    onGuideChange(updated)
    setNewQuestion('')
    setNewWhoToAsk('')
    onShowToast('已添加问题')
  }

  const updateQuestion = (id: string, updates: Partial<InterviewQuestion>) => {
    const guide = ensureGuide()
    const updated: InterviewGuide = {
      confirmed: guide.confirmed.map(q => (q.id === id ? { ...q, ...updates } : q)),
      pending: guide.pending.map(q => (q.id === id ? { ...q, ...updates } : q)),
      misleading: guide.misleading.map(q => (q.id === id ? { ...q, ...updates } : q))
    }
    onGuideChange(updated)
  }

  const removeQuestion = (category: CategoryKey, id: string) => {
    const guide = ensureGuide()
    onGuideChange({
      ...guide,
      [category]: guide[category].filter(q => q.id !== id)
    })
  }

  const moveQuestion = (id: string, from: CategoryKey, to: CategoryKey) => {
    const guide = ensureGuide()
    const question = guide[from].find(q => q.id === id)
    if (!question) return
    const updated: InterviewGuide = {
      ...guide,
      [from]: guide[from].filter(q => q.id !== id),
      [to]: [...guide[to], { ...question, category: to }]
    }
    onGuideChange(updated)
    onShowToast(`已移动到"${CATEGORY_META[to].label}"`)
  }

  const getTotalStats = () => {
    if (!interviewGuide) return { confirmed: 0, pending: 0, misleading: 0, total: 0 }
    const confirmed = interviewGuide.confirmed.length
    const pending = interviewGuide.pending.length
    const misleading = interviewGuide.misleading.length
    return { confirmed, pending, misleading, total: confirmed + pending + misleading }
  }

  const stats = getTotalStats()

  const canGenerate = caseInfo !== null

  const copyToClipboard = async () => {
    if (!interviewGuide) return
    const lines: string[] = []
    lines.push('【采访提纲】')
    lines.push(`案件：${caseInfo?.title || '未命名'}`)
    lines.push(`生成时间：${new Date().toLocaleString('zh-CN')}`)
    lines.push('')
    Object.keys(CATEGORY_META).forEach(key => {
      const k = key as CategoryKey
      const meta = CATEGORY_META[k]
      const questions = interviewGuide[k]
      if (questions.length > 0) {
        lines.push(`${meta.icon} 【${meta.label}】`)
        questions.forEach((q, i) => {
          lines.push(`  ${i + 1}. ${q.content}`)
          lines.push(`     → 采访对象：${q.whoToAsk}${q.note ? ` | 备注：${q.note}` : ''}`)
        })
        lines.push('')
      }
    })
    lines.push('—— 请根据实际采访情况调整提问顺序和措辞 ——')
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      onShowToast('提纲已复制到剪贴板')
    } catch {
      onShowToast('复制失败，请手动选择文本')
    }
  }

  return (
    <div className="interview-window">
      <div className="card interview-toolbar">
        <div className="toolbar-left">
          <h2>📋 采访提纲生成</h2>
          <span className="toolbar-hint">
            按"事实已确认 / 疑点待核实 / 容易引发误读"分类列出问题，避免漏问或误报
          </span>
        </div>
        <div className="toolbar-right">
          <button
            className="btn btn-secondary"
            onClick={copyToClipboard}
            disabled={!interviewGuide || stats.total === 0}
          >
            <span>📋</span> 复制提纲
          </button>
          <button
            className="btn btn-accent"
            onClick={onGenerate}
            disabled={!canGenerate}
          >
            <span>✨</span> {interviewGuide ? '重新生成' : '生成采访提纲'}
          </button>
        </div>
      </div>

      {!canGenerate && (
        <div className="card warning-banner">
          <span className="big-icon">📝</span>
          <div>
            <strong>请先在"案件核查"页面填写案件信息</strong>
            <p>系统将根据录入的素材、文字、地点、当事人信息自动生成结构化采访提纲</p>
          </div>
        </div>
      )}

      {!interviewGuide ? (
        <div className="card guide-empty">
          <div className="big-icon-icon">📋</div>
          <h3>采访提纲尚未生成</h3>
          <p>
            完成案件信息录入后，点击右上角"生成采访提纲"按钮，
            系统会根据核查清单自动整理出三类问题。
          </p>
          <div className="guide-empty-tips">
            <div className="tip-card tip-green">
              <div className="tip-icon">✅</div>
              <div>
                <h4>事实已确认</h4>
                <p>多信源验证的背景信息，作为采访切入点</p>
              </div>
            </div>
            <div className="tip-card tip-orange">
              <div className="tip-icon">❓</div>
              <div>
                <h4>疑点待核实</h4>
                <p>采访核心问题，必须获得明确答复方可报道</p>
              </div>
            </div>
            <div className="tip-card tip-red">
              <div className="tip-icon">⚠️</div>
              <div>
                <h4>容易引发误读</h4>
                <p>敏感问题，措辞需谨慎，报道需配说明</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="stats-row">
            {(['confirmed', 'pending', 'misleading'] as CategoryKey[]).map(k => {
              const meta = CATEGORY_META[k]
              return (
                <button
                  key={k}
                  className={`stat-card stat-${meta.color} ${activeCategory === k ? 'active' : ''}`}
                  onClick={() => setActiveCategory(k)}
                >
                  <div className="stat-icon">{meta.icon}</div>
                  <div className="stat-info">
                    <div className="stat-label">{meta.label}</div>
                    <div className="stat-count">{stats[k]} 个问题</div>
                  </div>
                </button>
              )
            })}
            <div className="stat-card stat-total">
              <div className="stat-icon">📊</div>
              <div className="stat-info">
                <div className="stat-label">总计</div>
                <div className="stat-count">{stats.total} 个问题</div>
              </div>
            </div>
          </div>

          <div className="card category-panel">
            <div className="category-header">
              <div className="category-title">
                <span className="category-icon">{CATEGORY_META[activeCategory].icon}</span>
                <h3>{CATEGORY_META[activeCategory].label}</h3>
              </div>
              <div className="category-desc">
                {CATEGORY_META[activeCategory].desc}
              </div>
            </div>
            <div className="category-hint-box">
              💡 <strong>采访建议：</strong>{CATEGORY_META[activeCategory].hint}
            </div>

            <div className="questions-list">
              {interviewGuide[activeCategory].length === 0 ? (
                <div className="empty-questions">
                  <div className="empty-icon">📭</div>
                  <p>此分类下暂无问题</p>
                  {activeCategory === 'confirmed' ? (
                    <p className="hint empty-confirmed-hint">
                      暂无已确认可复核的信息。请先在【案件核查】页勾选地点/当事人，
                      或在【核查清单】里完成至少 1 项，再"重新生成"采访提纲。
                    </p>
                  ) : (
                    <p className="hint">使用下方输入框添加自定义问题，或先生成核查清单再生成采访提纲</p>
                  )}
                </div>
              ) : (
                interviewGuide[activeCategory].map((q, i) => {
                  const linked = findLinkedChecklistItem(q)
                  const isExpanded = expandedRefs.has(q.id)
                  return (
                    <div
                      key={q.id}
                      className={`question-card ${q.askedAndClear ? 'asked-cleared' : ''}`}
                    >
                      <div className="question-index">
                        {q.askedAndClear ? '✅' : `Q${i + 1}`}
                      </div>
                      <div className="question-body">
                        <textarea
                          rows={2}
                          value={q.content}
                          onChange={e => updateQuestion(q.id, { content: e.target.value })}
                          className="question-content"
                        />
                        <div className="question-meta">
                          <div className="meta-item">
                            <span className="meta-label">🎤 采访对象：</span>
                            <input
                              type="text"
                              value={q.whoToAsk}
                              onChange={e => updateQuestion(q.id, { whoToAsk: e.target.value })}
                            />
                          </div>
                          <div className="meta-item">
                            <span className="meta-label">📝 备注：</span>
                            <input
                              type="text"
                              placeholder="提问技巧、注意事项..."
                              value={q.note || ''}
                              onChange={e => updateQuestion(q.id, { note: e.target.value })}
                            />
                          </div>
                        </div>

                        {linked && (
                          <div className="linked-checklist">
                            <button
                              type="button"
                              className="linked-toggle"
                              onClick={() => toggleRef(q.id)}
                            >
                              {isExpanded ? '▼' : '▶'} 🔗 对应核查清单项（点击{isExpanded ? '收起' : '展开'}）
                            </button>
                            {isExpanded && (
                              <div className={`linked-body priority-${linked.priority}`}>
                                <div className="linked-status">
                                  状态：{linked.checked ? '✅ 已完成' : '⬜ 未完成'}
                                  <span className={`linked-pri pri-${linked.priority}`}>
                                    {linked.priority === 'urgent' ? '【紧急】' : linked.priority === 'important' ? '【重要】' : ''}
                                  </span>
                                </div>
                                <div className="linked-content">{linked.content}</div>
                                {linked.note && <div className="linked-note">清单备注：{linked.note}</div>}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="interview-record">
                          <button
                            type="button"
                            className="linked-toggle"
                            onClick={() => toggleAnswer(q.id)}
                          >
                            {expandedAnswers.has(q.id) ? '▼' : '▶'} 🎙️ 采访记录（点击{expandedAnswers.has(q.id) ? '收起' : '展开'}）
                            {q.answer && <span className="record-badge has-answer">已记录</span>}
                            {q.denied && <span className="record-badge denied">对方否认</span>}
                            {(q.newLeads?.length || 0) > 0 && <span className="record-badge has-leads">+{(q.newLeads || []).length} 条新线索</span>}
                          </button>
                          {expandedAnswers.has(q.id) && (
                            <div className="record-body">
                              <div className="record-field">
                                <label>答复摘要：</label>
                                <textarea
                                  rows={3}
                                  placeholder="记录受访者的答复要点……"
                                  value={q.answer || ''}
                                  onChange={e => updateQuestion(q.id, { answer: e.target.value })}
                                />
                              </div>
                              <div className="record-field inline">
                                <label className="checkbox-inline">
                                  <input
                                    type="checkbox"
                                    checked={!!q.denied}
                                    onChange={e => updateQuestion(q.id, { denied: e.target.checked })}
                                  />
                                  <span>对方否认此说法</span>
                                </label>
                              </div>
                              <div className="record-leads">
                                <label>新线索（采访中新发现的时间/地点/说法/素材）：</label>
                                {(q.newLeads || []).length > 0 && (
                                  <div className="leads-list">
                                    {(q.newLeads || []).map(lead => (
                                      <div key={lead.id} className={`lead-item ${lead.imported ? 'imported' : ''}`}>
                                        <span className={`lead-kind kind-${lead.kind}`}>
                                          {lead.kind === 'time' ? '🕐时间' : lead.kind === 'location' ? '📍地点' : lead.kind === 'claim' ? '💬说法' : '📎素材'}
                                        </span>
                                        <span className="lead-content">{lead.content}</span>
                                        {lead.imported ? (
                                          <span className="lead-status imported">✅ 已导入</span>
                                        ) : (
                                          <button
                                            type="button"
                                            className="btn-lead-import"
                                            onClick={() => importLead(q.id, lead.id)}
                                          >
                                            导入到案件核查
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <div className="add-lead-row">
                                  <select
                                    value={newLeadInputs[q.id]?.kind || 'claim'}
                                    onChange={e => setNewLeadInputs(prev => ({ ...prev, [q.id]: { ...prev[q.id] || { kind: 'claim', content: '' }, kind: e.target.value as NewLead['kind'] } }))}
                                  >
                                    <option value="time">🕐 新时间</option>
                                    <option value="location">📍 新地点</option>
                                    <option value="claim">💬 新说法</option>
                                    <option value="source">📎 新素材</option>
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="输入新线索内容……"
                                    value={newLeadInputs[q.id]?.content || ''}
                                    onChange={e => setNewLeadInputs(prev => ({ ...prev, [q.id]: { kind: prev[q.id]?.kind || 'claim', content: e.target.value } }))}
                                    onKeyDown={e => { if (e.key === 'Enter') addNewLeadToQuestion(q.id) }}
                                  />
                                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => addNewLeadToQuestion(q.id)}>
                                    + 添加
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="question-actions">
                          {activeCategory !== 'confirmed' && (
                            <button
                              type="button"
                              className={`btn-asked-clear ${q.askedAndClear ? 'active' : ''}`}
                              onClick={() => toggleAskedAndSync(q)}
                            >
                              {q.askedAndClear ? '✅ 已问清楚（点此取消）' : '✅ 标记已问清楚（同步核查清单）'}
                            </button>
                          )}
                          <div className="move-group">
                            <span className="move-label">移动到：</span>
                            {(['confirmed', 'pending', 'misleading'] as CategoryKey[])
                              .filter(k => k !== activeCategory)
                              .map(k => (
                                <button
                                  key={k}
                                  className="btn-move"
                                  onClick={() => moveQuestion(q.id, activeCategory, k)}
                                  title={`移动到${CATEGORY_META[k].label}`}
                                >
                                  {CATEGORY_META[k].icon} {CATEGORY_META[k].label}
                                </button>
                              ))}
                          </div>
                          <button
                            className="btn-delete-q"
                            onClick={() => removeQuestion(activeCategory, q.id)}
                          >
                            🗑️ 删除
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="add-question-section">
              <h4>➕ 添加自定义问题</h4>
              <textarea
                rows={2}
                placeholder={`向"${CATEGORY_META[activeCategory].label}"分类添加问题...`}
                value={newQuestion}
                onChange={e => setNewQuestion(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addQuestion()
                }}
              />
              <div className="add-row">
                <input
                  type="text"
                  placeholder="建议采访对象（如：公安宣传科、当事人家属）"
                  value={newWhoToAsk}
                  onChange={e => setNewWhoToAsk(e.target.value)}
                />
                <button className="btn btn-secondary" onClick={addQuestion}>
                  <span>+</span> 添加问题
                </button>
              </div>
            </div>
          </div>

          {checklist && (
            <div className="card cross-ref-card">
              <h3>🔗 与核查清单对照</h3>
              <p className="cross-ref-hint">
                以下核查项仍未完成，建议在采访中重点关注，提问后及时更新状态：
              </p>
              <div className="cross-ref-grid">
                {(['unconfirmed', 'sourcesToContact', 'earliestSources'] as const).map(k => {
                  const items = checklist[k].filter(i => !i.checked)
                  if (items.length === 0) return null
                  const label = k === 'unconfirmed' ? '未确认时间地点' :
                               k === 'sourcesToContact' ? '待联系来源' : '素材溯源'
                  return (
                    <div key={k} className="cross-ref-col">
                      <h5>{label} ({items.length})</h5>
                      <ul>
                        {items.slice(0, 5).map(item => (
                          <li key={item.id} className="cross-ref-item">
                            <span>•</span>
                            <span className="cross-ref-text">{item.content.slice(0, 60)}{item.content.length > 60 ? '...' : ''}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="card ethics-card">
            <h3>⚖️ 采访伦理提醒</h3>
            <div className="ethics-grid">
              <div className="ethic-item">
                <div className="ethic-icon">🔒</div>
                <div>
                  <h5>保护隐私</h5>
                  <p>涉及未成年人、受害者、家属时，务必征得同意并做匿名化处理</p>
                </div>
              </div>
              <div className="ethic-item">
                <div className="ethic-icon">🎤</div>
                <div>
                  <h5>告知身份</h5>
                  <p>采访开始前明确告知记者身份、采访目的和报道用途</p>
                </div>
              </div>
              <div className="ethic-item">
                <div className="ethic-icon">📝</div>
                <div>
                  <h5>完整记录</h5>
                  <p>关键采访需录音或书面记录，避免"断章取义"的指控</p>
                </div>
              </div>
              <div className="ethic-item">
                <div className="ethic-icon">🚫</div>
                <div>
                  <h5>不诱导不承诺</h5>
                  <p>不诱导回答，不承诺"对内容进行修改"或"给予好处"</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
