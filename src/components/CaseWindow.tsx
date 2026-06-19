import { useState, useMemo } from 'react'
import type {
  CaseInfo,
  Checklist,
  SourceItem,
  TextEvidence,
  LocationInfo,
  PartyInfo,
  ChecklistItem,
  TimelineItem
} from '../types'
import {
  createEmptyCase,
  createEmptySource,
  createEmptyTextEvidence,
  createEmptyLocation,
  createEmptyParty,
  similarity
} from '../utils/generator'
import { v4 as uuidv4 } from 'uuid'

interface Props {
  caseInfo: CaseInfo | null
  checklist: Checklist | null
  onCaseUpdate: (c: CaseInfo) => void
  onChecklistChange: (c: Checklist | null) => void
  onGenerate: () => void
  onShowToast: (msg: string) => void
  onCreateCase: () => void
  timeline: TimelineItem[]
  onMergeLead: (leadId: string, targetType: 'location' | 'text' | 'source', targetId: string) => void
  onKeepLead: (leadId: string) => void
}

type SectionKey = 'sources' | 'texts' | 'locations' | 'parties'

export default function CaseWindow({
  caseInfo,
  checklist,
  onCaseUpdate,
  onChecklistChange,
  onGenerate,
  onShowToast,
  onCreateCase,
  timeline,
  onMergeLead,
  onKeepLead
}: Props) {
  const [activeSection, setActiveSection] = useState<SectionKey>('sources')
  const [checklistTab, setChecklistTab] = useState<keyof Checklist>('earliestSources')

  const ensureCase = () => {
    if (!caseInfo) {
      onCreateCase()
      return createEmptyCase()
    }
    return caseInfo
  }

  const updateField = <K extends keyof CaseInfo>(key: K, value: CaseInfo[K]) => {
    const c = ensureCase()
    onCaseUpdate({ ...c, [key]: value })
  }

  const addItem = <T extends { id: string }>(
    listKey: 'sources' | 'textEvidences' | 'locations' | 'parties',
    emptyItem: T
  ) => {
    const c = ensureCase()
    const list = c[listKey] as unknown as T[]
    onCaseUpdate({ ...c, [listKey]: [...list, emptyItem] })
    onShowToast('已添加一条记录')
  }

  const updateItem = <T extends { id: string }>(
    listKey: 'sources' | 'textEvidences' | 'locations' | 'parties',
    id: string,
    updates: Partial<T>
  ) => {
    const c = ensureCase()
    const list = c[listKey] as unknown as T[]
    onCaseUpdate({
      ...c,
      [listKey]: list.map(item => (item.id === id ? { ...item, ...updates } : item))
    })
  }

  const removeItem = (
    listKey: 'sources' | 'textEvidences' | 'locations' | 'parties',
    id: string
  ) => {
    const c = ensureCase()
    const list = c[listKey] as { id: string }[]
    onCaseUpdate({ ...c, [listKey]: list.filter(item => item.id !== id) })
  }

  const toggleChecklistItem = (category: keyof Checklist, id: string) => {
    if (!checklist) return
    const items = checklist[category]
    const updated = items.map(item =>
      item.id === id ? { ...item, checked: !item.checked } : item
    )
    onChecklistChange({ ...checklist, [category]: updated })
  }

  const updateChecklistItemNote = (category: keyof Checklist, id: string, note: string) => {
    if (!checklist) return
    const items = checklist[category]
    const updated = items.map(item =>
      item.id === id ? { ...item, note } : item
    )
    onChecklistChange({ ...checklist, [category]: updated })
  }

  const addCustomChecklistItem = (category: keyof Checklist, content: string) => {
    if (!content.trim()) return
    const newItem: ChecklistItem = {
      id: uuidv4(),
      content: content.trim(),
      checked: false,
      priority: 'normal'
    }
    if (!checklist) {
      const empty: Checklist = {
        earliestSources: [],
        repeatedClaims: [],
        unconfirmed: [],
        sourcesToContact: []
      }
      onChecklistChange({ ...empty, [category]: [...empty[category], newItem] })
    } else {
      onChecklistChange({ ...checklist, [category]: [...checklist[category], newItem] })
    }
    onShowToast('已添加自定义项')
  }

  const sections: { key: SectionKey; label: string; icon: string; count: number }[] = [
    { key: 'sources', label: '视频/素材链接', icon: '🎬', count: caseInfo?.sources.length || 0 },
    { key: 'texts', label: '截图文字', icon: '📝', count: caseInfo?.textEvidences.length || 0 },
    { key: 'locations', label: '地点描述', icon: '📍', count: caseInfo?.locations.length || 0 },
    { key: 'parties', label: '当事人称谓', icon: '👤', count: caseInfo?.parties.length || 0 }
  ]

  const checklistTabs: { key: keyof Checklist; label: string; icon: string }[] = [
    { key: 'earliestSources', label: '最早素材版本', icon: '🕐' },
    { key: 'repeatedClaims', label: '多次引用的说法', icon: '📢' },
    { key: 'unconfirmed', label: '未确认的时间地点', icon: '❓' },
    { key: 'sourcesToContact', label: '待联系来源', icon: '📞' }
  ]

  const getPriorityLabel = (p: ChecklistItem['priority']) => {
    switch (p) {
      case 'urgent': return { label: '紧急', color: 'urgent' }
      case 'important': return { label: '重要', color: 'important' }
      default: return { label: '常规', color: 'normal' }
    }
  }

  const getCompletionStats = () => {
    if (!checklist) return { done: 0, total: 0, pct: 0 }
    const all = [
      ...checklist.earliestSources,
      ...checklist.repeatedClaims,
      ...checklist.unconfirmed,
      ...checklist.sourcesToContact
    ]
    const done = all.filter(i => i.checked).length
    return { done, total: all.length, pct: all.length > 0 ? Math.round((done / all.length) * 100) : 0 }
  }

  const stats = getCompletionStats()

  return (
    <div className="case-window">
      <div className="case-left-panel">
        <div className="card case-info-card">
          <div className="card-header">
            <h2>📋 案件基础信息</h2>
            <button
              className="btn btn-accent"
              onClick={onGenerate}
              disabled={!caseInfo}
            >
              <span>✨</span> 生成核查清单
            </button>
          </div>
          <div className="form-grid">
            <div className="form-item full">
              <label>事件名称 / 标题</label>
              <input
                type="text"
                placeholder="如：XX区XX街道发生XX事件"
                value={caseInfo?.title || ''}
                onChange={e => updateField('title', e.target.value)}
                className="input-lg"
              />
            </div>
            <div className="form-item full">
              <label>事件简述（200字以内）</label>
              <textarea
                rows={3}
                placeholder="简要描述事件经过、涉及人员、当前网传主要内容等..."
                value={caseInfo?.summary || ''}
                onChange={e => updateField('summary', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="card evidence-card">
          <div className="card-header">
            <h2>📥 证据录入</h2>
          </div>
          <div className="section-tabs">
            {sections.map(s => (
              <button
                key={s.key}
                className={`section-tab ${activeSection === s.key ? 'active' : ''}`}
                onClick={() => setActiveSection(s.key)}
              >
                <span>{s.icon}</span>
                <span className="tab-label">{s.label}</span>
                {s.count > 0 && <span className="tab-count">{s.count}</span>}
              </button>
            ))}
          </div>

          <div className="section-content">
            {activeSection === 'sources' && (
              <div className="list-container">
                <div className="list-header-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => addItem<SourceItem>('sources', createEmptySource())}
                  >
                    <span>+</span> 添加视频/链接
                  </button>
                </div>
                {(caseInfo?.sources || []).length === 0 ? (
                  <EmptyState
                    icon="🎬"
                    text="暂未录入视频链接"
                    hint="点击上方按钮添加第一个素材来源"
                  />
                ) : (
                  caseInfo!.sources.map(src => (
                    <div key={src.id} className="list-item">
                      <div className="list-item-header">
                        <select
                          value={src.platform}
                          onChange={e => updateItem<SourceItem>('sources', src.id, { platform: e.target.value })}
                          className="platform-select"
                        >
                          <option>抖音</option>
                          <option>快手</option>
                          <option>微博</option>
                          <option>微信视频号</option>
                          <option>B站</option>
                          <option>小红书</option>
                          <option>今日头条</option>
                          <option>其他平台</option>
                        </select>
                        <input
                          type="date"
                          value={src.dateFound}
                          onChange={e => updateItem<SourceItem>('sources', src.id, { dateFound: e.target.value })}
                          disabled={src.dateUncertain}
                          style={src.dateUncertain ? { opacity: 0.4 } : undefined}
                        />
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={src.dateUncertain || false}
                            onChange={e => updateItem<SourceItem>('sources', src.id, { dateUncertain: e.target.checked })}
                          />
                          <span>时间不确定</span>
                        </label>
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={src.isEarliest || false}
                            onChange={e => updateItem<SourceItem>('sources', src.id, { isEarliest: e.target.checked })}
                          />
                          <span>疑似最早</span>
                        </label>
                        <button
                          className="btn-remove"
                          onClick={() => removeItem('sources', src.id)}
                          title="删除"
                        >
                          ✕
                        </button>
                      </div>
                      <input
                        type="text"
                        className="input-url"
                        placeholder="粘贴视频/素材链接"
                        value={src.url}
                        onChange={e => updateItem<SourceItem>('sources', src.id, { url: e.target.value })}
                      />
                      <div className="inline-inputs">
                        <input
                          type="text"
                          placeholder="标题"
                          value={src.title}
                          onChange={e => updateItem<SourceItem>('sources', src.id, { title: e.target.value })}
                        />
                        <input
                          type="text"
                          placeholder="发布者/账号名"
                          value={src.author}
                          onChange={e => updateItem<SourceItem>('sources', src.id, { author: e.target.value })}
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="视频内容描述、关键画面、关键语句..."
                        value={src.description}
                        onChange={e => updateItem<SourceItem>('sources', src.id, { description: e.target.value })}
                      />
                      <div className="confidence-row">
                        <span className="confidence-label">可信度:</span>
                        {(['high', 'medium', 'low'] as const).map(lvl => (
                          <label key={lvl} className="radio-inline">
                            <input
                              type="radio"
                              name={`conf-${src.id}`}
                              checked={src.confidence === lvl}
                              onChange={() => updateItem<SourceItem>('sources', src.id, { confidence: lvl })}
                            />
                            <span>
                              {lvl === 'high' ? '高' : lvl === 'medium' ? '中' : '低'}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeSection === 'texts' && (
              <div className="list-container">
                <div className="list-header-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => addItem<TextEvidence>('textEvidences', createEmptyTextEvidence())}
                  >
                    <span>+</span> 添加文字证据
                  </button>
                </div>
                {(caseInfo?.textEvidences || []).length === 0 ? (
                  <EmptyState
                    icon="📝"
                    text="暂未录入文字内容"
                    hint="将截图中的文字、评论区关键言论、聊天记录等粘贴到此处"
                  />
                ) : (
                  caseInfo!.textEvidences.map(t => (
                    <div key={t.id} className="list-item">
                      <div className="list-item-header">
                        <input
                          type="text"
                          placeholder="来源（如：微博评论、微信群聊、朋友圈）"
                          value={t.source}
                          onChange={e => updateItem<TextEvidence>('textEvidences', t.id, { source: e.target.value })}
                          style={{ flex: 2 }}
                        />
                        <input
                          type="date"
                          value={t.dateFound}
                          onChange={e => updateItem<TextEvidence>('textEvidences', t.id, { dateFound: e.target.value })}
                          disabled={t.dateUncertain}
                          style={t.dateUncertain ? { opacity: 0.4 } : undefined}
                        />
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={t.dateUncertain || false}
                            onChange={e => updateItem<TextEvidence>('textEvidences', t.id, { dateUncertain: e.target.checked })}
                          />
                          <span>时间不确定</span>
                        </label>
                        <button className="btn-remove" onClick={() => removeItem('textEvidences', t.id)}>✕</button>
                      </div>
                      <textarea
                        rows={3}
                        placeholder="粘贴文字内容..."
                        value={t.content}
                        onChange={e => updateItem<TextEvidence>('textEvidences', t.id, { content: e.target.value })}
                        className="textarea-text"
                      />
                      {t.fromInterview && (
                        <InterviewLeadBanner
                          leadId={t.id}
                          leadContent={t.content}
                          targetType="text"
                          existingItems={caseInfo!.textEvidences.filter(tt => tt.id !== t.id && tt.content.trim())}
                          onMerge={onMergeLead}
                          onKeep={onKeepLead}
                        />
                      )}
                      <div className="count-row">
                        <span>被引用次数:</span>
                        <input
                          type="number"
                          min={0}
                          value={t.quotedCount || 0}
                          onChange={e => updateItem<TextEvidence>('textEvidences', t.id, { quotedCount: parseInt(e.target.value) || 0 })}
                        />
                        <span className="hint">（相同内容在不同来源中出现的次数）</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeSection === 'locations' && (
              <div className="list-container">
                <div className="list-header-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => addItem<LocationInfo>('locations', createEmptyLocation())}
                  >
                    <span>+</span> 添加地点
                  </button>
                </div>
                {(caseInfo?.locations || []).length === 0 ? (
                  <EmptyState
                    icon="📍"
                    text="暂未录入地点"
                    hint="将素材中提到的所有地点逐一录入，标记是否已确认"
                  />
                ) : (
                  caseInfo!.locations.map(loc => (
                    <div key={loc.id} className="list-item">
                      <div className="list-item-header">
                        <label className="checkbox-inline confirm-checkbox">
                          <input
                            type="checkbox"
                            checked={loc.confirmed}
                            onChange={e => updateItem<LocationInfo>('locations', loc.id, { confirmed: e.target.checked })}
                          />
                          <span>{loc.confirmed ? '✅ 已确认' : '🔲 待确认'}</span>
                        </label>
                        <button className="btn-remove" onClick={() => removeItem('locations', loc.id)}>✕</button>
                      </div>
                      <input
                        type="text"
                        className="input-lg"
                        placeholder="地点描述（如：XX市XX区XX路XX小区门口）"
                        value={loc.description}
                        onChange={e => updateItem<LocationInfo>('locations', loc.id, { description: e.target.value })}
                      />
                      {loc.fromInterview && (
                        <InterviewLeadBanner
                          leadId={loc.id}
                          leadContent={loc.description}
                          targetType="location"
                          existingItems={caseInfo!.locations.filter(l => l.id !== loc.id && l.description.trim())}
                          onMerge={onMergeLead}
                          onKeep={onKeepLead}
                        />
                      )}
                      <input
                        type="text"
                        placeholder="此地点信息来源（如：某视频字幕、某微博描述）"
                        value={loc.source}
                        onChange={e => updateItem<LocationInfo>('locations', loc.id, { source: e.target.value })}
                      />
                      <div className="inline-inputs">
                        <input
                          type="date"
                          className="input-sm"
                          disabled={!!loc.dateUncertain}
                          style={{ opacity: loc.dateUncertain ? 0.4 : 1 }}
                          value={loc.dateFound || ''}
                          onChange={e => updateItem<LocationInfo>('locations', loc.id, { dateFound: e.target.value })}
                        />
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={!!loc.dateUncertain}
                            onChange={e => updateItem<LocationInfo>('locations', loc.id, { dateUncertain: e.target.checked })}
                          />
                          <span>时间不确定</span>
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeSection === 'parties' && (
              <div className="list-container">
                <div className="list-header-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => addItem<PartyInfo>('parties', createEmptyParty())}
                  >
                    <span>+</span> 添加当事人
                  </button>
                </div>
                {(caseInfo?.parties || []).length === 0 ? (
                  <EmptyState
                    icon="👤"
                    text="暂未录入当事人"
                    hint="录入视频/文字中提到的所有涉事人员，注意姓名准确性"
                  />
                ) : (
                  caseInfo!.parties.map(p => (
                    <div key={p.id} className="list-item">
                      <div className="list-item-header">
                        <label className="checkbox-inline confirm-checkbox">
                          <input
                            type="checkbox"
                            checked={p.contacted}
                            onChange={e => updateItem<PartyInfo>('parties', p.id, { contacted: e.target.checked })}
                          />
                          <span>{p.contacted ? '✅ 已联系' : '📞 待联系'}</span>
                        </label>
                        <button className="btn-remove" onClick={() => removeItem('parties', p.id)}>✕</button>
                      </div>
                      <div className="inline-inputs">
                        <input
                          type="text"
                          placeholder="姓名/称谓（如：张某某、目击者王先生）"
                          value={p.name}
                          onChange={e => updateItem<PartyInfo>('parties', p.id, { name: e.target.value })}
                        />
                        <input
                          type="text"
                          placeholder="角色（如：当事人、目击者、受害者家属）"
                          value={p.role}
                          onChange={e => updateItem<PartyInfo>('parties', p.id, { role: e.target.value })}
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="信息来源（从哪里获取到该人员信息）"
                        value={p.source}
                        onChange={e => updateItem<PartyInfo>('parties', p.id, { source: e.target.value })}
                      />
                      <div className="inline-inputs">
                        <input
                          type="date"
                          className="input-sm"
                          disabled={!!p.dateUncertain}
                          style={{ opacity: p.dateUncertain ? 0.4 : 1 }}
                          value={p.dateFound || ''}
                          onChange={e => updateItem<PartyInfo>('parties', p.id, { dateFound: e.target.value })}
                        />
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={!!p.dateUncertain}
                            onChange={e => updateItem<PartyInfo>('parties', p.id, { dateUncertain: e.target.checked })}
                          />
                          <span>时间不确定</span>
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="card timeline-card">
          <div className="card-header">
            <h2>🕒 素材时间线</h2>
            <span className="timeline-hint">按发现时间排列，不确定时间的内容单独标注，方便判断源头</span>
          </div>
          {!caseInfo ? (
            <EmptyState
              icon="🕒"
              text="请先录入案件素材"
              hint="在上方录入视频链接、截图文字、地点、当事人后，这里将自动生成时间线"
            />
          ) : timeline.length === 0 ? (
            <EmptyState
              icon="📭"
              text="当前案件暂无有效素材"
              hint="请确保至少录入一条有内容的视频、文字、地点或当事人"
            />
          ) : (
            <TimelineView items={timeline} />
          )}
        </div>
      </div>

      <div className="case-right-panel">
        <div className="card checklist-card">
          <div className="card-header">
            <h2>✅ 核查清单</h2>
            {checklist && (
              <div className="progress-box">
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${stats.pct}%` }} />
                </div>
                <span className="progress-text">{stats.done}/{stats.total} · {stats.pct}%</span>
              </div>
            )}
          </div>

          {!checklist ? (
            <div className="checklist-empty">
              <div className="big-icon">📋</div>
              <h3>尚未生成核查清单</h3>
              <p>填写左侧的案件信息和证据后，点击"生成核查清单"按钮</p>
              <p className="hint">系统会根据你录入的内容自动生成待核查项</p>
            </div>
          ) : (
            <>
              <div className="checklist-tabs">
                {checklistTabs.map(tab => {
                  const count = checklist[tab.key].length
                  const done = checklist[tab.key].filter(i => i.checked).length
                  return (
                    <button
                      key={tab.key}
                      className={`checklist-tab ${checklistTab === tab.key ? 'active' : ''}`}
                      onClick={() => setChecklistTab(tab.key)}
                    >
                      <span>{tab.icon}</span>
                      <span className="checklist-tab-label">{tab.label}</span>
                      <span className="checklist-tab-count">{done}/{count}</span>
                    </button>
                  )
                })}
              </div>

              <div className="checklist-content">
                {checklist[checklistTab].length === 0 ? (
                  <EmptyState
                    icon="📭"
                    text="暂无此分类下的项目"
                    hint="可以使用下方输入框添加自定义核查项"
                  />
                ) : (
                  <ul className="checklist-items">
                    {checklist[checklistTab].map(item => {
                      const p = getPriorityLabel(item.priority)
                      return (
                        <li key={item.id} className={`check-item ${item.checked ? 'checked' : ''}`}>
                          <label className="check-item-main">
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => toggleChecklistItem(checklistTab, item.id)}
                            />
                            <span className={`priority-tag priority-${p.color}`}>{p.label}</span>
                            <span className="check-item-content">{item.content}</span>
                          </label>
                          <div className="check-item-note">
                            <input
                              type="text"
                              placeholder="添加备注（如：已联系XX部门、电话XXX）"
                              value={item.note || ''}
                              onChange={e => updateChecklistItemNote(checklistTab, item.id, e.target.value)}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}

                <div className="add-custom-row">
                  <input
                    type="text"
                    placeholder={`在"${checklistTabs.find(t => t.key === checklistTab)?.label}"中添加自定义核查项...`}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        addCustomChecklistItem(checklistTab, e.currentTarget.value)
                        e.currentTarget.value = ''
                      }
                    }}
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={e => {
                      const input = e.currentTarget.previousElementSibling as HTMLInputElement
                      addCustomChecklistItem(checklistTab, input.value)
                      input.value = ''
                    }}
                  >
                    添加
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function TimelineView({ items }: { items: TimelineItem[] }) {
  const kindMeta: Record<TimelineItem['kind'], { icon: string; label: string; color: string }> = {
    source: { icon: '🎬', label: '视频/素材', color: 'kind-source' },
    text: { icon: '📝', label: '文字证据', color: 'kind-text' },
    location: { icon: '📍', label: '地点线索', color: 'kind-location' },
    party: { icon: '👤', label: '当事人', color: 'kind-party' }
  }

  const uncertain = items.filter(i => i.dateUncertain)
  const timeline = items.filter(i => !i.dateUncertain)

  return (
    <div className="timeline-view">
      {timeline.length > 0 && (
        <div className="timeline-section">
          <div className="timeline-section-title">
            <span className="dot-blue" /> 已标注时间的素材（按时间由早到晚）
          </div>
          <div className="timeline-track">
            {timeline.map((item, idx) => {
              const meta = kindMeta[item.kind]
              const showDate = idx === 0 || timeline[idx - 1].dateLabel !== item.dateLabel
              return (
                <div key={item.id} className={`timeline-entry ${meta.color}`}>
                  {showDate && <div className="timeline-date">{item.dateLabel}</div>}
                  <div className="timeline-node">
                    <div className="node-icon">{meta.icon}</div>
                    <div className="node-line" />
                  </div>
                  <div className="timeline-content">
                    <div className="timeline-title">
                      <span className="kind-tag">{meta.label}</span>
                      {item.title}
                    </div>
                    <div className="timeline-detail">{item.detail}</div>
                    <div className="timeline-meta">{item.meta}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {uncertain.length > 0 && (
        <div className="timeline-section timeline-uncertain">
          <div className="timeline-section-title">
            <span className="dot-orange" /> ⚠️ 时间不确定 / 待核实的线索（可能早于以上所有素材）
          </div>
          <div className="uncertain-grid">
            {uncertain.map(item => {
              const meta = kindMeta[item.kind]
              return (
                <div key={item.id} className={`uncertain-card ${meta.color}`}>
                  <div className="uncertain-head">
                    <span className="node-icon">{meta.icon}</span>
                    <span className="kind-tag">{meta.label}</span>
                    <span className="uncertain-badge">时间不确定</span>
                  </div>
                  <div className="uncertain-title">{item.title}</div>
                  <div className="uncertain-detail">{item.detail}</div>
                  <div className="uncertain-meta">{item.meta}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function InterviewLeadBanner({
  leadId,
  leadContent,
  targetType,
  existingItems,
  onMerge,
  onKeep
}: {
  leadId: string
  leadContent: string
  targetType: 'location' | 'text' | 'source'
  existingItems: Array<{ id: string; description?: string; content?: string; title?: string; url?: string }>
  onMerge: (leadId: string, targetType: 'location' | 'text' | 'source', targetId: string) => void
  onKeep: (leadId: string) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const similarItems = useMemo(() => {
    return existingItems
      .map(item => {
        const text = item.description || item.content || item.title || item.url || ''
        return { item, sim: similarity(text, leadContent) }
      })
      .filter(s => s.sim >= 0.4)
      .sort((a, b) => b.sim - a.sim)
  }, [existingItems, leadContent])

  if (!expanded) {
    return (
      <div className="interview-banner collapsed" onClick={() => setExpanded(true)}>
        <span className="interview-tag">🎤 采访新线索</span>
        <span className="interview-collapsed-hint">点击展开查看合并建议</span>
      </div>
    )
  }

  return (
    <div className="interview-banner">
      <div className="interview-banner-header">
        <span className="interview-tag">🎤 采访新线索</span>
        {similarItems.length > 0 && (
          <span className="interview-hint">
            发现 {similarItems.length} 条相似条目，建议合并
          </span>
        )}
        <button
          className="btn-mini"
          onClick={(e) => {
            e.stopPropagation()
            setExpanded(false)
          }}
        >
          收起
        </button>
      </div>
      {similarItems.length > 0 && (
        <div className="interview-similar-list">
          <div className="interview-similar-title">相似条目（相似度从高到低）：</div>
          {similarItems.map(({ item, sim }) => (
            <div key={item.id} className="interview-similar-item">
              <div className="interview-similar-text">
                {item.description || item.content || item.title || item.url}
              </div>
              <div className="interview-similar-actions">
                <span className="similarity-score">{Math.round(sim * 100)}%</span>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => onMerge(leadId, targetType, item.id)}
                >
                  合并到此条
                </button>
              </div>
            </div>
          ))}
          <div className="interview-banner-actions">
            <button className="btn btn-secondary btn-sm" onClick={() => onKeep(leadId)}>
              保留为新条目
            </button>
          </div>
        </div>
      )}
      {similarItems.length === 0 && (
        <div className="interview-no-similar">
          未发现相似条目，自动保留为新条目
          <button className="btn btn-secondary btn-sm" onClick={() => onKeep(leadId)}>
            确认
          </button>
        </div>
      )}
    </div>
  )
}

function EmptyState({ icon, text, hint }: { icon: string; text: string; hint?: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div className="empty-text">{text}</div>
      {hint && <div className="empty-hint">{hint}</div>}
    </div>
  )
}
