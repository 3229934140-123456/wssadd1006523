import { useMemo, useState } from 'react'
import type {
  CaseInfo,
  Checklist,
  ChecklistItem,
  CompareMaterial,
  InterviewGuide,
  InterviewQuestion,
  TimelineItem,
  TabKey
} from '../types'
import { getSourceCandidates } from '../utils/generator'

interface Props {
  caseInfo: CaseInfo | null
  checklist: Checklist | null
  compareMaterials: CompareMaterial[]
  interviewGuide: InterviewGuide | null
  timeline: TimelineItem[]
  onShowToast: (msg: string) => void
  onJumpToTab: (tab: TabKey) => void
}

type ViewMode = 'pre-meeting' | 'pre-publish'

const CHECKLIST_LABELS: Record<keyof Checklist, string> = {
  earliestSources: '最早出现的素材版本',
  repeatedClaims: '被多次引用的说法',
  unconfirmed: '未确认的时间地点/细节',
  sourcesToContact: '需要联系的官方/现场来源'
}

const RISK_ORDER: ChecklistItem['priority'][] = ['urgent', 'important', 'normal']

function countAll(list: Checklist | null) {
  if (!list) return { total: 0, done: 0 }
  const arr = [
    ...list.earliestSources,
    ...list.repeatedClaims,
    ...list.unconfirmed,
    ...list.sourcesToContact
  ]
  return { total: arr.length, done: arr.filter(i => i.checked).length }
}

export default function ReviewWindow({
  caseInfo,
  checklist,
  compareMaterials,
  interviewGuide,
  timeline,
  onJumpToTab
}: Props) {
  const [viewMode, setViewMode] = useState<ViewMode>('pre-meeting')
  const [expandedCandidates, setExpandedCandidates] = useState<Set<string>>(new Set())

  const overallChecklist = useMemo(() => countAll(checklist), [checklist])
  const progressPct =
    overallChecklist.total === 0 ? 0 : Math.round((overallChecklist.done / overallChecklist.total) * 100)

  const riskRankedItems = useMemo(() => {
    if (!checklist) return [] as Array<{ category: keyof Checklist; item: ChecklistItem }>
    const all: Array<{ category: keyof Checklist; item: ChecklistItem }> = []
      ; (Object.keys(CHECKLIST_LABELS) as Array<keyof Checklist>).forEach(cat => {
        checklist[cat].filter(i => !i.checked).forEach(item => {
          all.push({ category: cat, item })
        })
      })
    all.sort((a, b) => {
      const ra = RISK_ORDER.indexOf(a.item.priority)
      const rb = RISK_ORDER.indexOf(b.item.priority)
      if (ra !== rb) return ra - rb
      return a.item.content.length - b.item.content.length
    })
    return all
  }, [checklist])

  const interviewStats = useMemo(() => {
    if (!interviewGuide) return { total: 0, pendingAsked: 0, misleadingAsked: 0, confirmedCount: 0, pendingCount: 0, misleadingCount: 0, deniedCount: 0, newLeadsCount: 0 }
    const pendingAsked = interviewGuide.pending.filter(q => q.askedAndClear).length
    const misleadingAsked = interviewGuide.misleading.filter(q => q.askedAndClear).length
    const allQ = [...interviewGuide.confirmed, ...interviewGuide.pending, ...interviewGuide.misleading]
    const deniedCount = allQ.filter(q => q.denied).length
    const newLeadsCount = allQ.reduce((sum, q) => sum + (q.newLeads?.length || 0), 0)
    return {
      total: allQ.length,
      pendingAsked,
      misleadingAsked,
      confirmedCount: interviewGuide.confirmed.length,
      pendingCount: interviewGuide.pending.length,
      misleadingCount: interviewGuide.misleading.length,
      deniedCount,
      newLeadsCount
    }
  }, [interviewGuide])

  const compareStats = useMemo(() => {
    let traces = 0, phrases = 0, rewrites = 0
    compareMaterials.forEach(m => {
      traces += m.editTraces.length
      phrases += m.alteredPhrases.length
      rewrites += m.marketingRewrites.length
    })
    return { materials: compareMaterials.length, traces, phrases, rewrites, total: traces + phrases + rewrites }
  }, [compareMaterials])

  const sourceCandidates = useMemo(() => getSourceCandidates(timeline), [timeline])
  const uncertainTimelineCount = timeline.filter(t => t.dateUncertain).length

  const confirmedFacts = useMemo(() => {
    if (!interviewGuide) return [] as InterviewQuestion[]
    return interviewGuide.confirmed
  }, [interviewGuide])

  const cannotPublishItems = useMemo(() => {
    const items: { source: string; reason: string; content: string }[] = []
    if (checklist) {
      checklist.unconfirmed.filter(i => !i.checked).forEach(item => {
        items.push({ source: '核查清单·未确认', reason: '时间/地点/细节尚未核实', content: item.content })
      })
      checklist.repeatedClaims.filter(i => !i.checked).forEach(item => {
        items.push({ source: '核查清单·说法', reason: '说法未经原始来源确认', content: item.content })
      })
    }
    if (interviewGuide) {
      const allQ = [...interviewGuide.pending, ...interviewGuide.misleading]
      allQ.filter(q => q.denied).forEach(q => {
        items.push({ source: '采访记录·对方否认', reason: '受访方否认此说法，不得写入稿件', content: q.content })
      })
      allQ.filter(q => !q.askedAndClear && !q.denied).forEach(q => {
        items.push({ source: '采访提纲·未核实', reason: '此问题尚未得到明确答复', content: q.content.slice(0, 60) + (q.content.length > 60 ? '…' : '') })
      })
    }
    return items
  }, [checklist, interviewGuide])

  const verificationProcess = useMemo(() => {
    const steps: string[] = []
    if (caseInfo) {
      steps.push(`已录入 ${caseInfo.sources.length} 条公开素材、${caseInfo.textEvidences.length} 条文字证据、${caseInfo.locations.length} 个地点线索、${caseInfo.parties.length} 位当事人。`)
      const confirmedLocs = caseInfo.locations.filter(l => l.confirmed).length
      const contactedPs = caseInfo.parties.filter(p => p.contacted).length
      if (confirmedLocs > 0) steps.push(`${confirmedLocs} 个地点已核实。`)
      if (contactedPs > 0) steps.push(`${contactedPs} 位当事人已联系。`)
    }
    if (checklist) {
      steps.push(`核查清单共 ${overallChecklist.total} 项，已完成 ${overallChecklist.done} 项（${progressPct}%）。`)
    }
    if (compareStats.total > 0) {
      steps.push(`素材比对标注 ${compareStats.total} 处（✂️${compareStats.traces} 🔄${compareStats.phrases} 🎯${compareStats.rewrites}）。`)
    }
    if (interviewGuide) {
      const allQ = [...interviewGuide.confirmed, ...interviewGuide.pending, ...interviewGuide.misleading]
      const answered = allQ.filter(q => q.askedAndClear || q.answer).length
      steps.push(`采访提纲 ${interviewStats.total} 问题，已获得答复 ${answered} 条，对方否认 ${interviewStats.deniedCount} 条，新线索 ${interviewStats.newLeadsCount} 条。`)
    }
    return steps
  }, [caseInfo, checklist, interviewGuide, compareStats, interviewStats, overallChecklist, progressPct])

  const toggleCandidate = (id: string) => {
    setExpandedCandidates(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  if (!caseInfo && !checklist && !interviewGuide && compareMaterials.length <= 2 && !compareStats.total) {
    return (
      <div className="review-window">
        <div className="card review-empty">
          <div className="big-icon">📊</div>
          <h2>案件复盘视图</h2>
          <p>
            先在"案件核查"中录入信息、生成核查清单，再到"素材比对"和"采访提纲"完成工作，
            此页会自动汇总全局进度，并按"未完成风险"排序提醒。
          </p>
          <div className="review-empty-actions">
            <button className="btn btn-accent" onClick={() => onJumpToTab('case')}>
              📝 前往录入案件
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="review-window">
      <div className="card review-header-card">
        <div className="review-title">
          <h2>📊 案件复盘</h2>
          <p className="review-subtitle">
            案件：<strong>{caseInfo?.title || '未命名案件'}</strong>
            {caseInfo?.updatedAt && <> · 更新于 {new Date(caseInfo.updatedAt).toLocaleString('zh-CN')}</>}
          </p>
        </div>
        <div className="review-progress">
          <div className="progress-label">
            核查清单完成度：<strong>{overallChecklist.done}/{overallChecklist.total}</strong>（{progressPct}%）
          </div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${progressPct === 100 ? 'full' : progressPct >= 60 ? 'good' : progressPct >= 30 ? 'mid' : 'low'}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        <div className="view-mode-switch">
          <button
            className={`view-btn ${viewMode === 'pre-meeting' ? 'active' : ''}`}
            onClick={() => setViewMode('pre-meeting')}
          >
            📞 会前视图
          </button>
          <button
            className={`view-btn ${viewMode === 'pre-publish' ? 'active' : ''}`}
            onClick={() => setViewMode('pre-publish')}
          >
            📰 发稿前视图
          </button>
        </div>
      </div>

      {viewMode === 'pre-meeting' ? (
        <>
          <div className="review-grid">
            <div className="card stat-col">
              <h3>📈 全局进度</h3>
              <div className="stat-rows">
                <div className="stat-row">
                  <span className="stat-row-label">📑 核查项</span>
                  <span className={`stat-row-value ${overallChecklist.total === overallChecklist.done ? 'good' : 'warn'}`}>
                    {overallChecklist.done}/{overallChecklist.total} 已完成
                  </span>
                </div>
                <div className="stat-row">
                  <span className="stat-row-label">🕒 时间线</span>
                  <span className={`stat-row-value ${uncertainTimelineCount === 0 ? 'good' : 'warn'}`}>
                    {timeline.length} 条，含 {uncertainTimelineCount} 条时间不确定
                  </span>
                </div>
                <div className="stat-row">
                  <span className="stat-row-label">✂️ 素材比对标注</span>
                  <span className="stat-row-value">
                    {compareStats.materials} 份 · {compareStats.total} 处标注
                    （✂️{compareStats.traces} 🔄{compareStats.phrases} 🎯{compareStats.rewrites}）
                  </span>
                </div>
                <div className="stat-row">
                  <span className="stat-row-label">📋 采访提纲</span>
                  <span className="stat-row-value">
                    {interviewStats.total} 问题 ·
                    ✅{interviewStats.confirmedCount} ·
                    ❓{interviewStats.pendingCount}（已问{interviewStats.pendingAsked}）·
                    ⚠️{interviewStats.misleadingCount}（已问{interviewStats.misleadingAsked}）
                  </span>
                </div>
              </div>
              <div className="jump-buttons">
                <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('case')}>案件核查 →</button>
                <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('compare')}>素材比对 →</button>
                <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('interview')}>采访提纲 →</button>
              </div>
            </div>

            <div className="card risk-col">
              <div className="card-title-row">
                <h3>🔥 未完成风险（按优先级）</h3>
                <span className="risk-count">共 {riskRankedItems.length} 项</span>
              </div>
              {riskRankedItems.length === 0 ? (
                <div className="risk-empty"><span>🎉</span> 暂无未完成核查项！</div>
              ) : (
                <div className="risk-list">
                  {riskRankedItems.map(({ category, item }) => (
                    <div key={item.id} className={`risk-item risk-${item.priority}`}>
                      <div className="risk-header">
                        <span className={`risk-pri pri-${item.priority}`}>
                          {item.priority === 'urgent' ? '🔴 紧急' : item.priority === 'important' ? '🟠 重要' : '⚪ 一般'}
                        </span>
                        <span className="risk-cat">{CHECKLIST_LABELS[category]}</span>
                      </div>
                      <div className="risk-content">{item.content}</div>
                      {item.note && <div className="risk-note">📝 {item.note}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card source-cand-col">
              <div className="card-title-row">
                <h3>🏆 源头候选（按可信度排序）</h3>
                <span className="risk-count">{sourceCandidates.length} 个候选</span>
              </div>
              {sourceCandidates.length === 0 ? (
                <div className="risk-empty">暂无源头候选，先录入素材并标注时间/可信度</div>
              ) : (
                <div className="source-candidates">
                  {sourceCandidates.slice(0, 8).map((t, i) => (
                    <div key={t.id} className={`source-cand-item ${i === 0 ? 'top-cand' : ''}`}>
                      <div className="cand-header" onClick={() => toggleCandidate(t.id)}>
                        <span className="cand-rank">#{i + 1}</span>
                        <span className="cand-title">{t.title}</span>
                        <span className="cand-score">{t.sourceScore}分</span>
                        <span className={`cand-expand ${expandedCandidates.has(t.id) ? 'open' : ''}`}>▼</span>
                      </div>
                      {expandedCandidates.has(t.id) && (
                        <div className="cand-detail">
                          <div className="cand-meta">{t.meta} · {t.dateLabel}</div>
                          {t.sourceReasons && t.sourceReasons.length > 0 && (
                            <div className="cand-reasons">
                              <strong>评分依据：</strong>
                              <ul>
                                {t.sourceReasons.map((r, ri) => (
                                  <li key={ri}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {t.detail && <div className="cand-detail-text">{t.detail}</div>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card mixed-col">
              <h3>📋 采访待问（重点）</h3>
              {!interviewGuide || (interviewGuide.pending.length + interviewGuide.misleading.length === 0) ? (
                <div className="risk-empty">暂无采访问题，到采访提纲页生成</div>
              ) : (
                <div className="interview-summary">
                  {interviewGuide.pending.filter(q => !q.askedAndClear).slice(0, 4).map(q => (
                    <div key={q.id} className="sum-item sum-pending">
                      <span className="sum-tag">❓ 待核实</span>
                      <div className="sum-text">{q.content.slice(0, 50)}{q.content.length > 50 ? '…' : ''}</div>
                      <div className="sum-who">🎤 {q.whoToAsk}</div>
                    </div>
                  ))}
                  {interviewGuide.misleading.filter(q => !q.askedAndClear).slice(0, 3).map(q => (
                    <div key={q.id} className="sum-item sum-misleading">
                      <span className="sum-tag">⚠️ 易误读</span>
                      <div className="sum-text">{q.content.slice(0, 50)}{q.content.length > 50 ? '…' : ''}</div>
                      <div className="sum-who">🎤 {q.whoToAsk}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="divider" />
              <h3>✂️ 素材比对标注摘要</h3>
              {compareStats.total === 0 ? (
                <div className="risk-empty">暂无标注</div>
              ) : (
                <div className="compare-summary">
                  {compareMaterials.filter(m => m.editTraces.length + m.alteredPhrases.length + m.marketingRewrites.length > 0).map(m => (
                    <div key={m.id} className="sum-material">
                      <div className="sum-mat-title">
                        【{m.platform || '未知平台'}】{m.title || '无标题'}
                        <span className="sum-mat-author">· {m.author || '匿名'}</span>
                      </div>
                      {m.editTraces.length > 0 && <div className="sum-anno">✂️ {m.editTraces.join('；')}</div>}
                      {m.alteredPhrases.length > 0 && <div className="sum-anno">🔄 {m.alteredPhrases.join('；')}</div>}
                      {m.marketingRewrites.length > 0 && <div className="sum-anno">🎯 {m.marketingRewrites.join('；')}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card review-footer-tips">
            <h3>🎯 会前建议</h3>
            <ol>
              {riskRankedItems.length > 0 && (
                <li>优先讨论 <strong>{riskRankedItems.filter(r => r.item.priority === 'urgent').length}</strong> 项紧急核查项，明确由谁在什么时限前完成。</li>
              )}
              {uncertainTimelineCount > 0 && (
                <li>时间线上有 <strong>{uncertainTimelineCount}</strong> 条线索时间不确定，请重点溯源，避免误判源头。</li>
              )}
              {sourceCandidates.length > 0 && (
                <li>当前最可能的源头候选：<strong>{sourceCandidates[0]?.title}</strong>（{sourceCandidates[0]?.sourceScore}分），请在会上确认或反驳。</li>
              )}
              {compareStats.total > 0 && (
                <li>素材比对共标注 <strong>{compareStats.total}</strong> 处可疑加工点，请核对报道中引用的每一帧画面和每一句配文。</li>
              )}
              <li>采访提纲中"事实已确认"部分的所有问题都要现场向对方复核一遍，不能因"内部已核实"就跳过。</li>
            </ol>
          </div>
        </>
      ) : (
        <>
          <div className="review-grid">
            <div className="card pub-confirmed-col">
              <div className="card-title-row">
                <h3>✅ 已确认事实（可写入稿件）</h3>
                <span className="risk-count">{confirmedFacts.length} 条</span>
              </div>
              {confirmedFacts.length === 0 ? (
                <div className="risk-empty">暂无已确认事实，请先完成核查清单和采访</div>
              ) : (
                <div className="confirmed-list">
                  {confirmedFacts.map((q, i) => (
                    <div key={q.id} className="confirmed-item">
                      <span className="confirmed-idx">{i + 1}</span>
                      <div className="confirmed-body">
                        <div className="confirmed-content">{q.content}</div>
                        {(q.askedAndClear || q.answer) && <div className="confirmed-answer">📎 采访答复：{q.answer || '对方确认，未否认'}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card pub-cannot-col">
              <div className="card-title-row">
                <h3>🚫 仍不能写入稿件的内容</h3>
                <span className="risk-count">{cannotPublishItems.length} 条</span>
              </div>
              {cannotPublishItems.length === 0 ? (
                <div className="risk-empty"><span>🎉</span> 所有内容均已核实，可放心写稿！</div>
              ) : (
                <div className="cannot-list">
                  {cannotPublishItems.slice(0, 15).map((item, i) => (
                    <div key={i} className="cannot-item">
                      <span className={`cannot-source ${item.source.includes('否认') ? 'denied' : ''}`}>
                        {item.source}
                      </span>
                      <span className="cannot-reason">{item.reason}</span>
                      <div className="cannot-content">{item.content.slice(0, 80)}{item.content.length > 80 ? '…' : ''}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card pub-process-col">
              <div className="card-title-row">
                <h3>📝 需在稿件中注明的核查过程</h3>
              </div>
              <div className="process-text">
                <p><strong>【本报道核查过程】</strong></p>
                {verificationProcess.map((step, i) => (
                  <p key={i}>{i + 1}. {step}</p>
                ))}
                {riskRankedItems.length > 0 && (
                  <p className="process-warn">
                    ⚠️ 仍有 {riskRankedItems.length} 项核查未完成，建议在稿件末尾注明"截至发稿时，部分信息仍在核实中"。
                  </p>
                )}
                {interviewStats.deniedCount > 0 && (
                  <p className="process-warn">
                    ⚠️ 采访中有 {interviewStats.deniedCount} 条说法被受访方否认，涉及内容不得写入稿件，或在稿件中明确标注"受访方已否认"。
                  </p>
                )}
              </div>
            </div>

            <div className="card pub-source-col">
              <div className="card-title-row">
                <h3>🏆 稿件素材源头引用建议</h3>
              </div>
              {sourceCandidates.length === 0 ? (
                <div className="risk-empty">暂无源头候选</div>
              ) : (
                <div className="source-candidates compact">
                  {sourceCandidates.slice(0, 5).map((t, i) => (
                    <div key={t.id} className={`source-cand-item ${i === 0 ? 'top-cand' : ''}`}>
                      <div className="cand-header" onClick={() => toggleCandidate(t.id)}>
                        <span className="cand-rank">#{i + 1}</span>
                        <span className="cand-title">{t.title}</span>
                        <span className="cand-score">{t.sourceScore}分</span>
                        <span className={`cand-expand ${expandedCandidates.has(t.id) ? 'open' : ''}`}>▼</span>
                      </div>
                      {expandedCandidates.has(t.id) && (
                        <div className="cand-detail">
                          {t.sourceReasons && (
                            <div className="cand-reasons">
                              <ul>{t.sourceReasons.map((r, ri) => <li key={ri}>{r}</li>)}</ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
