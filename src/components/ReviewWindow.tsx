import { useMemo } from 'react'
import type {
  CaseInfo,
  Checklist,
  ChecklistItem,
  CompareMaterial,
  InterviewGuide,
  TimelineItem,
  TabKey
} from '../types'

interface Props {
  caseInfo: CaseInfo | null
  checklist: Checklist | null
  compareMaterials: CompareMaterial[]
  interviewGuide: InterviewGuide | null
  timeline: TimelineItem[]
  onShowToast: (msg: string) => void
  onJumpToTab: (tab: TabKey) => void
}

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
  const overallChecklist = useMemo(() => countAll(checklist), [checklist])
  const progressPct =
    overallChecklist.total === 0 ? 0 : Math.round((overallChecklist.done / overallChecklist.total) * 100)

  // 汇总所有未完成的核查项，按风险优先级排序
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
    if (!interviewGuide) return { total: 0, pendingAsked: 0, misleadingAsked: 0 }
    const pendingAsked = interviewGuide.pending.filter(q => q.askedAndClear).length
    const misleadingAsked = interviewGuide.misleading.filter(q => q.askedAndClear).length
    return {
      total: interviewGuide.confirmed.length + interviewGuide.pending.length + interviewGuide.misleading.length,
      pendingAsked,
      misleadingAsked,
      confirmedCount: interviewGuide.confirmed.length,
      pendingCount: interviewGuide.pending.length,
      misleadingCount: interviewGuide.misleading.length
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

  const uncertainTimelineCount = timeline.filter(t => t.dateUncertain).length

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
          {progressPct < 100 && (
            <button className="btn btn-sm btn-secondary" onClick={() => onJumpToTab('case')}>
              查看核查清单 →
            </button>
          )}
        </div>
      </div>

      <div className="review-grid">
        {/* 全局统计卡 */}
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
                {compareStats.materials} 份素材 · {compareStats.total} 处标注
                （✂️{compareStats.traces} 🔄{compareStats.phrases} 🎯{compareStats.rewrites}）
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row-label">📋 采访提纲</span>
              <span className="stat-row-value">
                {interviewStats.total} 问题 ·
                ✅复核{interviewStats.confirmedCount} ·
                ❓待核{interviewStats.pendingCount}（已问{interviewStats.pendingAsked}）·
                ⚠️误读{interviewStats.misleadingCount}（已问{interviewStats.misleadingAsked}）
              </span>
            </div>
          </div>
          <div className="jump-buttons">
            <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('case')}>案件核查 →</button>
            <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('compare')}>素材比对 →</button>
            <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('interview')}>采访提纲 →</button>
          </div>
        </div>

        {/* 风险优先：未完成核查项 */}
        <div className="card risk-col">
          <div className="card-title-row">
            <h3>🔥 未完成风险（按优先级）</h3>
            <span className="risk-count">共 {riskRankedItems.length} 项</span>
          </div>
          {riskRankedItems.length === 0 ? (
            <div className="risk-empty">
              <span>🎉</span> 暂无未完成核查项，继续保持！
            </div>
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

        {/* 时间线摘要 */}
        <div className="card timeline-col">
          <div className="card-title-row">
            <h3>🕒 素材时间线（摘要）</h3>
            <span className="timeline-count">{timeline.length} 条线索</span>
          </div>
          {timeline.length === 0 ? (
            <div className="risk-empty">暂无线索，先到案件核查录入素材和地点</div>
          ) : (
            <div className="review-timeline">
              {timeline.slice(0, 12).map(t => (
                <div key={t.id} className={`review-tl-item kind-${t.kind} ${t.dateUncertain ? 'uncertain' : ''}`}>
                  <div className="review-tl-date">{t.dateLabel}</div>
                  <div className="review-tl-body">
                    <div className="review-tl-title">{t.title}</div>
                    {t.dateUncertain && <div className="review-tl-flag">⚠️ 时间不确定</div>}
                  </div>
                </div>
              ))}
              {timeline.length > 12 && (
                <div className="review-tl-more" onClick={() => onJumpToTab('case')}>
                  还有 {timeline.length - 12} 条，前往案件核查查看 →
                </div>
              )}
            </div>
          )}
        </div>

        {/* 采访提纲待问摘要 + 素材比对标注摘要 */}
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
            <div className="risk-empty">暂无标注，到素材比对页标注剪辑痕迹、二次加工语句、营销号改写点</div>
          ) : (
            <div className="compare-summary">
              {compareMaterials.filter(m => m.editTraces.length + m.alteredPhrases.length + m.marketingRewrites.length > 0).map(m => (
                <div key={m.id} className="sum-material">
                  <div className="sum-mat-title">
                    【{m.platform || '未知平台'}】{m.title || '无标题'}
                    <span className="sum-mat-author">· {m.author || '匿名'}</span>
                  </div>
                  {m.editTraces.length > 0 && (
                    <div className="sum-anno">✂️ 剪辑痕迹：{m.editTraces.join('；')}</div>
                  )}
                  {m.alteredPhrases.length > 0 && (
                    <div className="sum-anno">🔄 二次加工：{m.alteredPhrases.join('；')}</div>
                  )}
                  {m.marketingRewrites.length > 0 && (
                    <div className="sum-anno">🎯 营销改写：{m.marketingRewrites.join('；')}</div>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="jump-buttons compact">
            <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('interview')}>打开采访提纲 →</button>
            <button className="btn btn-sm btn-ghost" onClick={() => onJumpToTab('compare')}>打开素材比对 →</button>
          </div>
        </div>
      </div>

      <div className="card review-footer-tips">
        <h3>🎯 编辑部会议建议</h3>
        <ol>
          {riskRankedItems.length > 0 && (
            <li>优先讨论 <strong>{riskRankedItems.filter(r => r.item.priority === 'urgent').length}</strong> 项紧急核查项
              ，明确由谁在什么时限前完成，避免影响发稿时效。</li>
          )}
          {uncertainTimelineCount > 0 && (
            <li>时间线上有 <strong>{uncertainTimelineCount}</strong> 条线索时间不确定，请重点溯源，
              避免把"后出现的版本"误当成"源头素材"。</li>
          )}
          {compareStats.total > 0 && (
            <li>素材比对共标注 <strong>{compareStats.total}</strong> 处可疑加工点，请核对报道中引用的每一帧画面和每一句配文。</li>
          )}
          <li>采访提纲中 <strong>"事实已确认"</strong> 部分的所有问题都要现场向对方复核一遍，
            不能因"内部已核实"就跳过，避免后续出现口径冲突。</li>
          <li>所有报道必须附上 <strong>核查过程说明</strong>（至少列出核查了哪些信源、是否联系到当事人），
            一旦引发舆情，编辑部可快速说明事实核查步骤。</li>
        </ol>
      </div>
    </div>
  )
}
