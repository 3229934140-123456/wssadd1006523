import { useState } from 'react'
import type { CompareMaterial, CompareAnnotationType } from '../types'
import { createEmptyCompareMaterial, analyzeDifferences } from '../utils/generator'
import { v4 as uuidv4 } from 'uuid'

interface Props {
  materials: CompareMaterial[]
  onMaterialsChange: (m: CompareMaterial[]) => void
  onShowToast: (msg: string) => void
  onAddToChecklist: (platform: string, author: string, type: CompareAnnotationType, text: string) => void
  onAddToInterview: (platform: string, author: string, type: CompareAnnotationType, text: string) => void
}

type AnnotationType = 'editTraces' | 'alteredPhrases' | 'marketingRewrites'

const ANNOTATION_META: Record<
  AnnotationType,
  { label: string; icon: string; color: string; placeholder: string; hint: string }
> = {
  editTraces: {
    label: '剪辑痕迹',
    icon: '✂️',
    color: 'red',
    placeholder: '如：00:23处画面跳跃、疑似被截断',
    hint: '标注视频中疑似被剪辑、加速、拼接的时间点和位置'
  },
  alteredPhrases: {
    label: '二次加工语句',
    icon: '🔄',
    color: 'orange',
    placeholder: '如：将"冲突"改写为"斗殴"',
    hint: '标注标题/配文中被改写、添加或删除的关键语句'
  },
  marketingRewrites: {
    label: '营销号改写',
    icon: '🎯',
    color: 'purple',
    placeholder: '如：添加"震惊！""惨不忍睹"等情绪化词语',
    hint: '标注疑似营销号为吸引眼球而添加的夸张、情绪化表述'
  }
}

const PLATFORMS = ['抖音', '快手', '微博', '微信视频号', 'B站', '小红书', '今日头条', '西瓜视频', '知乎', '其他']

export default function CompareWindow({
  materials,
  onMaterialsChange,
  onShowToast,
  onAddToChecklist,
  onAddToInterview
}: Props) {
  const [newAnnotation, setNewAnnotation] = useState<Record<string, string>>({})
  const warnings = analyzeDifferences(materials)

  const updateMaterial = (id: string, updates: Partial<CompareMaterial>) => {
    onMaterialsChange(materials.map(m => (m.id === id ? { ...m, ...updates } : m)))
  }

  const addMaterial = () => {
    onMaterialsChange([...materials, createEmptyCompareMaterial()])
    onShowToast('已添加一个素材对比卡片')
  }

  const removeMaterial = (id: string) => {
    if (materials.length <= 2) {
      onShowToast('至少需要保留2个素材进行对比')
      return
    }
    onMaterialsChange(materials.filter(m => m.id !== id))
  }

  const addAnnotation = (materialId: string, type: AnnotationType) => {
    const key = `${materialId}-${type}`
    const text = newAnnotation[key]?.trim()
    if (!text) return

    const material = materials.find(m => m.id === materialId)
    if (!material) return

    const updated: CompareMaterial = {
      ...material,
      [type]: [...material[type], text]
    }
    updateMaterial(materialId, updated)
    setNewAnnotation({ ...newAnnotation, [key]: '' })
    onShowToast(`已添加${ANNOTATION_META[type].label}标注`)
  }

  const removeAnnotation = (materialId: string, type: AnnotationType, index: number) => {
    const material = materials.find(m => m.id === materialId)
    if (!material) return
    const list = [...material[type]]
    list.splice(index, 1)
    updateMaterial(materialId, { [type]: list } as Partial<CompareMaterial>)
  }

  const getPlatformColor = (platform: string) => {
    const colors: Record<string, string> = {
      '抖音': 'badge-douyin',
      '快手': 'badge-kuaishou',
      '微博': 'badge-weibo',
      '微信视频号': 'badge-wechat',
      'B站': 'badge-bili',
      '小红书': 'badge-xhs',
      '今日头条': 'badge-toutiao',
      '西瓜视频': 'badge-xigua',
      '知乎': 'badge-zhihu'
    }
    return colors[platform] || 'badge-default'
  }

  return (
    <div className="compare-window">
      <div className="card compare-toolbar">
        <div className="toolbar-left">
          <h2>⚖️ 多平台素材比对</h2>
          <span className="toolbar-hint">
            并排查看不同平台的同款视频、标题和配文，标注加工痕迹
          </span>
        </div>
        <div className="toolbar-right">
          <button
            className="btn btn-secondary"
            onClick={() => {
              let count = 0
              materials.forEach(m => {
                (['editTraces', 'alteredPhrases', 'marketingRewrites'] as AnnotationType[]).forEach(atype => {
                  m[atype].forEach(text => {
                    onAddToChecklist(m.platform, m.author, atype, text)
                    count++
                  })
                })
              })
              if (count > 0) {
                onShowToast(`已将全部 ${count} 条标注导入核查清单`)
              } else {
                onShowToast('当前没有可导入的标注')
              }
            }}
          >
            <span>📥</span> 全部导入核查
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              let count = 0
              materials.forEach(m => {
                (['editTraces', 'alteredPhrases', 'marketingRewrites'] as AnnotationType[]).forEach(atype => {
                  m[atype].forEach(text => {
                    onAddToInterview(m.platform, m.author, atype, text)
                    count++
                  })
                })
              })
              if (count > 0) {
                onShowToast(`已将全部 ${count} 条标注导入采访提纲`)
              } else {
                onShowToast('当前没有可导入的标注')
              }
            }}
          >
            <span>📥</span> 全部导入采访
          </button>
          <button className="btn btn-secondary" onClick={addMaterial}>
            <span>+</span> 添加素材
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="card analysis-warnings">
          <h3>🔍 智能分析提示</h3>
          <ul>
            {warnings.map((w, i) => (
              <li key={i} className="warning-item">
                <span className="warning-icon">⚠️</span>
                <span className="warning-text">{w}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="materials-grid" style={{ gridTemplateColumns: `repeat(${Math.min(materials.length, 4)}, 1fr)` }}>
        {materials.map((material, idx) => (
          <div key={material.id} className="material-card card">
            <div className="material-card-header">
              <div className="material-index">#{idx + 1}</div>
              <div className={`platform-badge ${getPlatformColor(material.platform)}`}>
                <select
                  value={material.platform}
                  onChange={e => updateMaterial(material.id, { platform: e.target.value })}
                  className="platform-select-inline"
                >
                  {PLATFORMS.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <button
                className="btn-remove"
                onClick={() => removeMaterial(material.id)}
                title="移除此素材"
              >
                ✕
              </button>
            </div>

            <div className="material-field">
              <label className="field-label">🔗 素材链接</label>
              <input
                type="text"
                placeholder="粘贴该素材的链接"
                value={material.sourceUrl}
                onChange={e => updateMaterial(material.id, { sourceUrl: e.target.value })}
                className="material-input"
              />
            </div>

            <div className="material-field-row">
              <div className="material-field half">
                <label className="field-label">👤 发布者</label>
                <input
                  type="text"
                  placeholder="账号名"
                  value={material.author}
                  onChange={e => updateMaterial(material.id, { author: e.target.value })}
                />
              </div>
              <div className="material-field half">
                <label className="field-label">📅 发布日期</label>
                <input
                  type="date"
                  value={material.uploadDate}
                  onChange={e => updateMaterial(material.id, { uploadDate: e.target.value })}
                />
              </div>
            </div>

            <div className="material-field compare-block">
              <div className="compare-block-header">
                <span className="field-label">📌 标题</span>
                <div className="block-tools">
                  <label className="has-note">
                    {material.titleNote && '📝'}
                  </label>
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="输入该素材的标题"
                value={material.title}
                onChange={e => updateMaterial(material.id, { title: e.target.value })}
                className="compare-textarea"
              />
              <input
                type="text"
                placeholder="标注标题中的可疑之处..."
                value={material.titleNote}
                onChange={e => updateMaterial(material.id, { titleNote: e.target.value })}
                className="note-input"
              />
            </div>

            <div className="material-field compare-block">
              <div className="compare-block-header">
                <span className="field-label">💬 配文 / 描述</span>
              </div>
              <textarea
                rows={3}
                placeholder="粘贴视频配文、评论引导、话题标签等"
                value={material.caption}
                onChange={e => updateMaterial(material.id, { caption: e.target.value })}
                className="compare-textarea"
              />
              <input
                type="text"
                placeholder="标注配文中的可疑之处..."
                value={material.captionNote}
                onChange={e => updateMaterial(material.id, { captionNote: e.target.value })}
                className="note-input"
              />
            </div>

            <div className="material-field compare-block">
              <div className="compare-block-header">
                <span className="field-label">🎬 视频内容备注</span>
              </div>
              <textarea
                rows={2}
                placeholder="记录画面内容、出现的人物/物体/地点特征等..."
                value={material.videoNote}
                onChange={e => updateMaterial(material.id, { videoNote: e.target.value })}
                className="compare-textarea"
              />
            </div>

            {(Object.keys(ANNOTATION_META) as AnnotationType[]).map(atype => {
              const meta = ANNOTATION_META[atype]
              const key = `${material.id}-${atype}`
              const list = material[atype]
              return (
                <div key={atype} className={`annotation-section annotation-${meta.color}`}>
                  <div className="annotation-header">
                    <span className="annotation-icon">{meta.icon}</span>
                    <span className="annotation-label">{meta.label}</span>
                    <span className="annotation-count">{list.length}</span>
                  </div>
                  {list.length > 0 && (
                    <ul className="annotation-list">
                      {list.map((item, i) => (
                        <li key={`${atype}-${i}`} className="annotation-item">
                          <span className="annotation-bullet"></span>
                          <span className="annotation-text">{item}</span>
                          <div className="annotation-actions">
                            <button
                              className="action-btn action-to-checklist"
                              title="加入核查清单"
                              onClick={() => {
                                onAddToChecklist(material.platform, material.author, atype, item)
                                onShowToast('已加入核查清单→多次引用的说法')
                              }}
                            >
                              ✅ 核查
                            </button>
                            <button
                              className="action-btn action-to-interview"
                              title="加入采访提纲"
                              onClick={() => {
                                onAddToInterview(material.platform, material.author, atype, item)
                                onShowToast('已加入采访提纲')
                              }}
                            >
                              📋 采访
                            </button>
                            <button
                              className="annotation-remove"
                              onClick={() => removeAnnotation(material.id, atype, i)}
                              title="删除标注"
                            >
                              ✕
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="annotation-input-row">
                    <input
                      type="text"
                      placeholder={meta.placeholder}
                      value={newAnnotation[key] || ''}
                      onChange={e => setNewAnnotation({ ...newAnnotation, [key]: e.target.value })}
                      onKeyDown={e => {
                        if (e.key === 'Enter') addAnnotation(material.id, atype)
                      }}
                    />
                    <button
                      className="btn btn-sm"
                      onClick={() => addAnnotation(material.id, atype)}
                    >
                      标注
                    </button>
                  </div>
                  <div className="annotation-hint">{meta.hint}</div>
                </div>
              )
            })}
          </div>
        ))}
      </div>

      <div className="card compare-summary">
        <h3>📊 比对说明</h3>
        <ul className="summary-list">
          <li><span className="tag-red">✂️ 剪辑痕迹</span>：记录画面跳跃、时间戳异常、镜头突然切换、画质突然变化等</li>
          <li><span className="tag-orange">🔄 二次加工语句</span>：对比原始标题/配文，找出被改写、替换或添加的内容</li>
          <li><span className="tag-purple">🎯 营销号改写</span>：识别添加了"震惊""突发""难以置信"等夸张词的营销号套路</li>
        </ul>
        <div className="summary-reminder">
          <strong>💡 提示：</strong>
          标注完成后，可配合"案件核查"中的清单判断哪一版本最接近事实原貌。
          如发现多个版本互相矛盾，<em>切勿</em>采信传播量最大的版本，而应以时间最早、来源最权威的版本为基础进行核实。
        </div>
      </div>
    </div>
  )
}
