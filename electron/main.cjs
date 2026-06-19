const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

const isDev = process.env.NODE_ENV === 'development'

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1200,
    minHeight: 768,
    title: '热点溯源助手',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  mainWindow.setMenuBarVisibility(false)

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('export-report', async (_event, data) => {
  const format = data.format || 'json'
  const dateStr = new Date().toISOString().slice(0, 10)
  const caseTitle = (data.caseInfo?.title || '未命名案件').trim().replace(/[\\/:*?"<>|]/g, '')

  let defaultPath
  let title
  let filters

  if (format === 'pre-meeting') {
    title = '导出会前简报'
    defaultPath = `会前简报_${caseTitle}_${dateStr}.txt`
    filters = [
      { name: '文本文件', extensions: ['txt'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  } else if (format === 'pre-publication') {
    title = '导出发稿前核查说明'
    defaultPath = `发稿前核查_${caseTitle}_${dateStr}.txt`
    filters = [
      { name: '文本文件', extensions: ['txt'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  } else {
    title = '导出核查报告'
    defaultPath = `核查报告_${dateStr}.json`
    filters = [
      { name: 'JSON 文件', extensions: ['json'] },
      { name: '文本文件', extensions: ['txt'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  }

  const result = await dialog.showSaveDialog({
    title,
    defaultPath,
    filters
  })

  if (!result.canceled && result.filePath) {
    const ext = path.extname(result.filePath).toLowerCase()
    let content = ''
    
    if (format === 'pre-meeting') {
      content = formatAsPreMeetingBriefing(data)
    } else if (format === 'pre-publication') {
      content = formatAsPrePublicationNote(data)
    } else if (ext === '.json') {
      content = JSON.stringify(data, null, 2)
    } else {
      content = formatAsText(data)
    }
    
    fs.writeFileSync(result.filePath, content, 'utf-8')
    return { success: true, path: result.filePath }
  }
  
  return { success: false }
})

function formatAsText(data) {
  const lines = []
  lines.push('='.repeat(60))
  lines.push('热点溯源核查报告')
  lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`)
  lines.push('='.repeat(60))
  lines.push('')
  
  if (data.caseInfo) {
    lines.push('【案件基础信息】')
    lines.push(`事件名称: ${data.caseInfo.title || '未填写'}`)
    lines.push(`录入时间: ${data.caseInfo.createdAt || ''}`)
    if (data.caseInfo.summary) lines.push(`编辑备注: ${data.caseInfo.summary}`)
    lines.push('')

    if (data.caseInfo.locations?.length) {
      lines.push('  ■ 地点线索（含时间状态）:')
      data.caseInfo.locations.forEach((loc, i) => {
        const timeStatus = (!loc.dateFound || loc.dateUncertain)
          ? `⚠️ 时间待核实${loc.dateFound ? `（已填：${loc.dateFound}但标记不确定）` : ''}`
          : `📅 发现时间：${loc.dateFound}`
        const confirmStatus = loc.confirmed ? '✅ 已核实' : '❓ 待核实'
        lines.push(`    ${i + 1}. ${loc.description || '(空描述)'}`)
        lines.push(`       来源: ${loc.source || '未标注'}`)
        lines.push(`       ${timeStatus} · ${confirmStatus}`)
      })
      lines.push('')
    }

    if (data.caseInfo.parties?.length) {
      lines.push('  ■ 当事人信息:')
      data.caseInfo.parties.forEach((p, i) => {
        const timeStatus = (!p.dateFound || p.dateUncertain) ? '⚠️ 时间待核实' : `📅 发现时间：${p.dateFound}`
        const status = p.contacted ? '📞 已联系' : '📞 待联系'
        lines.push(`    ${i + 1}. ${p.name || '(空)'}${p.role ? `（${p.role}）` : ''} · ${timeStatus} · ${status}`)
        if (p.source) lines.push(`       来源: ${p.source}`)
      })
      lines.push('')
    }

    if (data.caseInfo.sources?.length) {
      lines.push('  ■ 公开视频/素材:')
      data.caseInfo.sources.forEach((s, i) => {
        const flag = []
        if (s.isEarliest) flag.push('疑似最早')
        if (s.dateUncertain) flag.push('⚠️时间不确定')
        if (s.confidence) flag.push(`可信度:${s.confidence}`)
        lines.push(`    ${i + 1}. [${s.platform || '未知平台'}] ${s.title || '(无标题)'}`)
        lines.push(`       链接: ${s.url || '未填'}`)
        lines.push(`       发布/发现时间: ${s.dateFound || '未填'} · 作者: ${s.author || '匿名'}${flag.length ? ' · ' + flag.join(' · ') : ''}`)
        if (s.description) lines.push(`       备注: ${s.description}`)
      })
      lines.push('')
    }

    if (data.caseInfo.textEvidences?.length) {
      lines.push('  ■ 截图文字证据:')
      data.caseInfo.textEvidences.forEach((t, i) => {
        const flag = []
        if (t.dateUncertain) flag.push('⚠️时间不确定')
        if (t.quotedCount) flag.push(`被引用 ${t.quotedCount} 次`)
        lines.push(`    ${i + 1}. ${t.content || '(空文字)'}${flag.length ? ' [' + flag.join(' | ') + ']' : ''}`)
        lines.push(`       来源: ${t.source || '未标注'} · 时间: ${t.dateFound || '未填'}`)
      })
      lines.push('')
    }
  }
  
  if (data.checklist) {
    lines.push('【核查清单】')
    const showList = (label, arr) => {
      if (!arr?.length) return
      lines.push(`  ■ ${label} (${arr.filter(a => a.checked).length}/${arr.length} 完成):`)
      arr.forEach((item, i) => {
        const mark = item.checked ? '✅' : '⬜'
        const pri = item.priority === 'urgent' ? '【紧急】' : item.priority === 'important' ? '【重要】' : ''
        lines.push(`    ${mark} ${pri}${i + 1}. ${item.content}`)
        if (item.note) lines.push(`       备注: ${item.note}`)
      })
    }
    showList('最早出现的素材版本', data.checklist.earliestSources)
    showList('被多次引用的说法', data.checklist.repeatedClaims)
    showList('尚未确认的时间地点/细节', data.checklist.unconfirmed)
    showList('需要联系的官方/现场来源', data.checklist.sourcesToContact)
    lines.push('')
  }
  
  if (data.interviewGuide) {
    lines.push('【采访提纲】')
    const showQ = (label, arr, mark) => {
      if (!arr?.length) {
        lines.push(`  □ ${label}: (暂无内容，请先完成核查清单后重新生成)`)
        return
      }
      lines.push(`  □ ${label} (${arr.length} 条):`)
      arr.forEach((q, i) => {
        const asked = q.askedAndClear ? '✅已问清楚' : ''
        lines.push(`    ${mark || ''} ${i + 1}. ${q.content}${asked ? ` [${asked}]` : ''}`)
        lines.push(`       建议采访对象: ${q.whoToAsk}`)
        if (q.note) lines.push(`       提示: ${q.note}`)
        if (q.checklistItemId) lines.push(`       对应核查清单项: #${q.checklistItemId.slice(0, 8)}`)
      })
    }
    showQ('事实已确认（向对方复核）', data.interviewGuide.confirmed, '✓')
    showQ('疑点待核实', data.interviewGuide.pending, '❓')
    showQ('容易引发误读（需特别说明）', data.interviewGuide.misleading, '⚠️')
    lines.push('')
  }

  if (data.compareMaterials?.length) {
    lines.push('【素材比对标注】')
    data.compareMaterials.forEach((m, i) => {
      lines.push(`  ${i + 1}. [${m.platform || '未知平台'}] ${m.title || '无标题'} · 作者: ${m.author || '匿名'}`)
      if (m.editTraces?.length) lines.push(`     ✂️ 剪辑痕迹: ${m.editTraces.join('；')}`)
      if (m.alteredPhrases?.length) lines.push(`     🔄 二次加工语句: ${m.alteredPhrases.join('；')}`)
      if (m.marketingRewrites?.length) lines.push(`     🎯 营销号改写点: ${m.marketingRewrites.join('；')}`)
    })
    lines.push('')
  }
  
  lines.push('='.repeat(60))
  lines.push('本报告由热点溯源助手生成，仅供编辑部内部参考。')
  lines.push('请记者务必完成实地核查后，方可发布报道。')
  lines.push('='.repeat(60))
  
  return lines.join('\n')
}

function formatAsPreMeetingBriefing(data) {
  const lines = []
  const caseTitle = data.caseInfo?.title?.trim() || '未命名案件'
  const dateStr = new Date().toISOString().slice(0, 10)
  const timeStr = new Date().toLocaleString('zh-CN')

  lines.push('='.repeat(60))
  lines.push(`会前简报 - ${caseTitle}`)
  lines.push(`生成时间: ${timeStr}`)
  lines.push('='.repeat(60))
  lines.push('')

  lines.push('【会议时间】')
  lines.push(`  ${timeStr}`)
  lines.push('')

  if (data.caseInfo) {
    lines.push('【案件基本信息】')
    lines.push(`  事件名称: ${caseTitle}`)
    lines.push(`  录入时间: ${data.caseInfo.createdAt || ''}`)
    if (data.caseInfo.summary) lines.push(`  编辑备注: ${data.caseInfo.summary}`)
    
    const totalItems = []
    const uncertainItems = []
    
    if (data.caseInfo.locations?.length) {
      data.caseInfo.locations.forEach(loc => {
        if (loc.dateUncertain || !loc.dateFound) {
          uncertainItems.push(`地点: ${loc.description}`)
        }
      })
    }
    if (data.caseInfo.textEvidences?.length) {
      data.caseInfo.textEvidences.forEach(t => {
        if (t.dateUncertain || !t.dateFound) {
          uncertainItems.push(`线索: ${t.content.slice(0, 30)}${t.content.length > 30 ? '…' : ''}`)
        }
      })
    }
    if (data.caseInfo.sources?.length) {
      data.caseInfo.sources.forEach(s => {
        if (s.dateUncertain || !s.dateFound) {
          uncertainItems.push(`素材: ${s.title || s.url}`)
        }
      })
    }
    
    if (uncertainItems.length > 0) {
      lines.push('  时间不确定项:')
      uncertainItems.forEach(item => {
        lines.push(`    【时间不确定】${item}`)
      })
    }
    lines.push('')
  }

  if (data.checklist) {
    const allItems = [
      ...data.checklist.earliestSources,
      ...data.checklist.repeatedClaims,
      ...data.checklist.unconfirmed,
      ...data.checklist.sourcesToContact
    ]
    const completed = allItems.filter(i => i.checked).length
    const total = allItems.length
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0

    lines.push('【核查清单完成率】')
    lines.push(`  ${completed}/${total} 项已完成 (${rate}%)`)
    lines.push(`  最早出现的素材版本: ${data.checklist.earliestSources.filter(i => i.checked).length}/${data.checklist.earliestSources.length}`)
    lines.push(`  被多次引用的说法: ${data.checklist.repeatedClaims.filter(i => i.checked).length}/${data.checklist.repeatedClaims.length}`)
    lines.push(`  尚未确认的时间地点/细节: ${data.checklist.unconfirmed.filter(i => i.checked).length}/${data.checklist.unconfirmed.length}`)
    lines.push(`  需要联系的官方/现场来源: ${data.checklist.sourcesToContact.filter(i => i.checked).length}/${data.checklist.sourcesToContact.length}`)
    lines.push('')
  }

  if (data.assignedTasks?.length) {
    lines.push('【已分派任务列表】')
    const byAssignee = {}
    data.assignedTasks.forEach(task => {
      if (!byAssignee[task.assignee]) byAssignee[task.assignee] = []
      byAssignee[task.assignee].push(task)
    })

    Object.entries(byAssignee).forEach(([assignee, tasks]) => {
      lines.push(`  ■ 负责人: ${assignee}`)
      tasks.forEach((task, i) => {
        const status = task.completed ? '✅ 已完成' : '⏳ 进行中'
        const category = task.category || task.targetType || '未分类'
        lines.push(`    ${i + 1}. [${category}] ${task.title}`)
        lines.push(`       截止时间: ${task.deadline || '未设置'} · ${status}`)
        if (task.note) lines.push(`       备注: ${task.note}`)
      })
    })
    lines.push('')
  }

  if (data.checklist) {
    const allUnfinished = [
      ...data.checklist.earliestSources.filter(i => !i.checked),
      ...data.checklist.repeatedClaims.filter(i => !i.checked),
      ...data.checklist.unconfirmed.filter(i => !i.checked),
      ...data.checklist.sourcesToContact.filter(i => !i.checked)
    ]

    if (allUnfinished.length > 0) {
      const priorityOrder = { urgent: 0, important: 1, normal: 2 }
      allUnfinished.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])

      lines.push('【未完成风险清单】')
      allUnfinished.forEach((item, i) => {
        const pri = item.priority === 'urgent' ? '🔴 紧急' : item.priority === 'important' ? '🟡 重要' : '🟢 一般'
        lines.push(`  ${pri} ${i + 1}. ${item.content}`)
        if (item.note) lines.push(`     备注: ${item.note}`)
      })
      lines.push('')
    }
  }

  if (data.interviewGuide) {
    const allQuestions = [
      ...data.interviewGuide.confirmed,
      ...data.interviewGuide.pending,
      ...data.interviewGuide.misleading
    ].filter(q => !q.askedAndClear)

    if (allQuestions.length > 0) {
      lines.push('【采访待问问题清单】')
      allQuestions.forEach((q, i) => {
        const cat = q.category === 'confirmed' ? '✓ 复核' : q.category === 'pending' ? '❓ 待核实' : '⚠️ 易误读'
        lines.push(`  ${cat} ${i + 1}. ${q.content}`)
        lines.push(`     采访对象: ${q.whoToAsk}`)
      })
      lines.push('')
    }
  }

  const timeline = buildTimelineForExport(data)
  const candidates = timeline
    .filter(t => t.kind === 'source' || t.kind === 'text')
    .filter(t => (t.sourceScore ?? 0) > 0)
    .sort((a, b) => (b.sourceScore ?? 0) - (a.sourceScore ?? 0))
    .slice(0, 3)

  if (candidates.length > 0) {
    lines.push('【源头候选 TOP3】')
    candidates.forEach((c, i) => {
      const uncertain = c.dateUncertain ? '【时间不确定】' : ''
      lines.push(`  ${i + 1}. ${uncertain}${c.title}`)
      lines.push(`     可信度评分: ${c.sourceScore} 分`)
      lines.push(`     依据: ${c.sourceReasons?.join('；') || '无'}`)
    })
    lines.push('')
  }

  lines.push('【会议建议】')
  if (data.checklist) {
    const allItems = [
      ...data.checklist.earliestSources,
      ...data.checklist.repeatedClaims,
      ...data.checklist.unconfirmed,
      ...data.checklist.sourcesToContact
    ]
    const unfinished = allItems.filter(i => !i.checked)
    const urgentCount = unfinished.filter(i => i.priority === 'urgent').length
    const importantCount = unfinished.filter(i => i.priority === 'important').length

    if (urgentCount > 0) {
      lines.push(`  1. 优先讨论 ${urgentCount} 项紧急未完成事项，明确责任人与截止时间`)
    }
    if (importantCount > 0) {
      lines.push(`  2. 规划 ${importantCount} 项重要事项的核查路径`)
    }
    if (data.assignedTasks?.filter(t => !t.completed).length > 0) {
      lines.push(`  3. 跟进 ${data.assignedTasks.filter(t => !t.completed).length} 项进行中任务的进度`)
    }
    if (data.interviewGuide?.pending?.length > 0) {
      lines.push(`  4. 确认 ${data.interviewGuide.pending.length} 个待核实问题的采访安排`)
    }
    lines.push(`  5. 评估当前核查进度是否满足发稿时间要求`)
  }
  lines.push('')

  lines.push('='.repeat(60))
  lines.push('本简报由热点溯源助手生成，仅供编辑部内部会议使用。')
  lines.push('='.repeat(60))

  return lines.join('\n')
}

function formatAsPrePublicationNote(data) {
  const lines = []
  const caseTitle = data.caseInfo?.title?.trim() || '未命名案件'
  const timeStr = new Date().toLocaleString('zh-CN')

  lines.push('='.repeat(60))
  lines.push(`发稿前核查说明 - ${caseTitle}`)
  lines.push(`生成时间: ${timeStr}`)
  lines.push('='.repeat(60))
  lines.push('')

  lines.push('一、已确认事实（可写入稿件）')
  lines.push('-' .repeat(40))
  const confirmedFacts = []

  if (data.caseInfo?.locations?.length) {
    data.caseInfo.locations.forEach(loc => {
      if (loc.confirmed && loc.description.trim()) {
        const uncertain = (loc.dateUncertain || !loc.dateFound) ? '【时间不确定】' : ''
        confirmedFacts.push(`${uncertain}事件地点：${loc.description}（来源：${loc.source || '已核实'}）`)
      }
    })
  }

  if (data.caseInfo?.parties?.length) {
    data.caseInfo.parties.forEach(p => {
      if (p.contacted && p.name.trim()) {
        const uncertain = (p.dateUncertain || !p.dateFound) ? '【时间不确定】' : ''
        confirmedFacts.push(`${uncertain}已联系：${p.name}${p.role ? `（${p.role}）` : ''}（来源：${p.source || '已核实'}）`)
      }
    })
  }

  if (data.caseInfo?.sources?.length) {
    data.caseInfo.sources.forEach(s => {
      if (s.isEarliest && !s.dateUncertain && s.dateFound) {
        confirmedFacts.push(`最早公开素材：【${s.platform}】${s.title || '素材'}（${s.dateFound}，作者：${s.author || '匿名'}）`)
      }
    })
  }

  if (data.checklist) {
    const allChecked = [
      ...data.checklist.earliestSources.filter(i => i.checked),
      ...data.checklist.repeatedClaims.filter(i => i.checked),
      ...data.checklist.unconfirmed.filter(i => i.checked),
      ...data.checklist.sourcesToContact.filter(i => i.checked)
    ]
    allChecked.forEach(item => {
      confirmedFacts.push(item.content)
    })
  }

  if (confirmedFacts.length > 0) {
    confirmedFacts.forEach((fact, i) => {
      lines.push(`  ${i + 1}. ${fact}`)
    })
  } else {
    lines.push('  （暂无已确认事实，请先完成核查工作）')
  }
  lines.push('')

  lines.push('二、仍不能写入稿件的内容')
  lines.push('-' .repeat(40))
  const unconfirmedItems = []

  if (data.caseInfo?.locations?.length) {
    data.caseInfo.locations.forEach(loc => {
      if (!loc.confirmed && loc.description.trim()) {
        const uncertain = (loc.dateUncertain || !loc.dateFound) ? '【时间不确定】' : ''
        unconfirmedItems.push({
          content: `${uncertain}事件地点待核实：${loc.description}`,
          source: loc.source || '未标注',
          reason: '地点未通过官方或现场核实'
        })
      }
    })
  }

  if (data.caseInfo?.textEvidences?.length) {
    data.caseInfo.textEvidences.forEach(t => {
      if (t.content.trim()) {
        const uncertain = (t.dateUncertain || !t.dateFound) ? '【时间不确定】' : ''
        unconfirmedItems.push({
          content: `${uncertain}待核实说法：${t.content.slice(0, 50)}${t.content.length > 50 ? '…' : ''}`,
          source: t.source || '未标注',
          reason: '文字证据未通过两个以上独立信源交叉验证'
        })
      }
    })
  }

  if (data.caseInfo?.parties?.length) {
    data.caseInfo.parties.forEach(p => {
      if (!p.contacted && p.name.trim()) {
        const uncertain = (p.dateUncertain || !p.dateFound) ? '【时间不确定】' : ''
        unconfirmedItems.push({
          content: `${uncertain}当事人信息待核实：${p.name}${p.role ? `（${p.role}）` : ''}`,
          source: p.source || '未标注',
          reason: '尚未联系当事人本人核实身份信息'
        })
      }
    })
  }

  if (data.checklist) {
    const allUnchecked = [
      ...data.checklist.earliestSources.filter(i => !i.checked),
      ...data.checklist.repeatedClaims.filter(i => !i.checked),
      ...data.checklist.unconfirmed.filter(i => !i.checked),
      ...data.checklist.sourcesToContact.filter(i => !i.checked)
    ]
    allUnchecked.forEach(item => {
      const pri = item.priority === 'urgent' ? '【紧急】' : item.priority === 'important' ? '【重要】' : ''
      unconfirmedItems.push({
        content: `${pri}${item.content}`,
        source: item.note || '核查清单',
        reason: '尚未完成核查工作'
      })
    })
  }

  if (unconfirmedItems.length > 0) {
    unconfirmedItems.forEach((item, i) => {
      lines.push(`  ${i + 1}. ${item.content}`)
      lines.push(`     来源：${item.source}`)
      lines.push(`     原因：${item.reason}`)
    })
  } else {
    lines.push('  （所有内容均已核实）')
  }
  lines.push('')

  lines.push('三、核查过程说明')
  lines.push('-' .repeat(40))
  const verificationSteps = []

  if (data.caseInfo?.sources?.length > 0) {
    verificationSteps.push(`已录入 ${data.caseInfo.sources.length} 条公开视频/素材，进行多平台溯源比对`)
  }
  if (data.caseInfo?.textEvidences?.length > 0) {
    verificationSteps.push(`已收集 ${data.caseInfo.textEvidences.length} 条文字证据，进行相似说法合并`)
  }
  if (data.caseInfo?.locations?.length > 0) {
    const confirmed = data.caseInfo.locations.filter(l => l.confirmed).length
    verificationSteps.push(`已核实 ${confirmed}/${data.caseInfo.locations.length} 个地点信息`)
  }
  if (data.caseInfo?.parties?.length > 0) {
    const contacted = data.caseInfo.parties.filter(p => p.contacted).length
    verificationSteps.push(`已联系 ${contacted}/${data.caseInfo.parties.length} 位当事人/相关方`)
  }
  if (data.compareMaterials?.length > 0) {
    const withAnnotations = data.compareMaterials.filter(m => 
      m.editTraces.length > 0 || m.alteredPhrases.length > 0 || m.marketingRewrites.length > 0
    ).length
    verificationSteps.push(`已比对 ${data.compareMaterials.length} 份素材，标注 ${withAnnotations} 份存在加工痕迹`)
  }
  if (data.checklist) {
    const allItems = [
      ...data.checklist.earliestSources,
      ...data.checklist.repeatedClaims,
      ...data.checklist.unconfirmed,
      ...data.checklist.sourcesToContact
    ]
    const completed = allItems.filter(i => i.checked).length
    verificationSteps.push(`核查清单共 ${allItems.length} 项，已完成 ${completed} 项`)
  }
  if (data.interviewGuide) {
    const total = data.interviewGuide.confirmed.length + data.interviewGuide.pending.length + data.interviewGuide.misleading.length
    const asked = [...data.interviewGuide.confirmed, ...data.interviewGuide.pending, ...data.interviewGuide.misleading]
      .filter(q => q.askedAndClear).length
    verificationSteps.push(`采访提纲共 ${total} 个问题，已问清 ${asked} 个`)
  }
  if (data.assignedTasks?.length > 0) {
    const completed = data.assignedTasks.filter(t => t.completed).length
    verificationSteps.push(`已分派 ${data.assignedTasks.length} 项任务，完成 ${completed} 项`)
  }

  if (verificationSteps.length > 0) {
    verificationSteps.forEach((step, i) => {
      lines.push(`  ${i + 1}. ${step}`)
    })
  } else {
    lines.push('  （尚未开展核查工作）')
  }
  lines.push('')

  lines.push('四、稿件素材源头引用建议（TOP3 候选）')
  lines.push('-' .repeat(40))
  const timeline = buildTimelineForExport(data)
  const candidates = timeline
    .filter(t => t.kind === 'source' || t.kind === 'text')
    .filter(t => (t.sourceScore ?? 0) > 0)
    .sort((a, b) => (b.sourceScore ?? 0) - (a.sourceScore ?? 0))
    .slice(0, 3)

  if (candidates.length > 0) {
    candidates.forEach((c, i) => {
      const uncertain = c.dateUncertain ? '【时间不确定】' : ''
      lines.push(`  ${i + 1}. ${uncertain}${c.title}`)
      lines.push(`     可信度评分: ${c.sourceScore} 分`)
      lines.push(`     引用建议: 建议${c.sourceScore >= 30 ? '优先' : c.sourceScore >= 15 ? '视情况' : '谨慎'}使用`)
      lines.push(`     依据: ${c.sourceReasons?.join('；') || '无'}`)
    })
  } else {
    lines.push('  （暂无合适的源头候选，建议补充素材后重新评估）')
  }
  lines.push('')

  lines.push('五、待完成事项提醒')
  lines.push('-' .repeat(40))
  const reminders = []

  if (data.checklist) {
    const urgentUnfinished = [
      ...data.checklist.earliestSources,
      ...data.checklist.repeatedClaims,
      ...data.checklist.unconfirmed,
      ...data.checklist.sourcesToContact
    ].filter(i => !i.checked && i.priority === 'urgent')

    if (urgentUnfinished.length > 0) {
      reminders.push(`🔴 有 ${urgentUnfinished.length} 项紧急核查任务未完成，发稿前必须完成`)
    }

    const importantUnfinished = [
      ...data.checklist.earliestSources,
      ...data.checklist.repeatedClaims,
      ...data.checklist.unconfirmed,
      ...data.checklist.sourcesToContact
    ].filter(i => !i.checked && i.priority === 'important')

    if (importantUnfinished.length > 0) {
      reminders.push(`🟡 有 ${importantUnfinished.length} 项重要核查任务未完成，建议尽快完成`)
    }
  }

  if (data.assignedTasks?.filter(t => !t.completed).length > 0) {
    reminders.push(`⏳ 有 ${data.assignedTasks.filter(t => !t.completed).length} 项分派任务正在进行中`)
  }

  if (data.interviewGuide) {
    const pendingQuestions = [...data.interviewGuide.confirmed, ...data.interviewGuide.pending, ...data.interviewGuide.misleading]
      .filter(q => !q.askedAndClear).length
    if (pendingQuestions > 0) {
      reminders.push(`📋 有 ${pendingQuestions} 个采访问题尚未问清`)
    }
  }

  const timelineAll = buildTimelineForExport(data)
  const uncertainCount = timelineAll.filter(t => t.dateUncertain).length
  if (uncertainCount > 0) {
    reminders.push(`⚠️ 有 ${uncertainCount} 条信息的时间标记为不确定，请优先核实`)
  }

  if (reminders.length > 0) {
    reminders.forEach((r, i) => {
      lines.push(`  ${i + 1}. ${r}`)
    })
  } else {
    lines.push('  ✅ 所有核查事项均已完成，可进入发稿流程')
  }
  lines.push('')

  lines.push('='.repeat(60))
  lines.push('本说明由热点溯源助手生成，仅供发稿前终审参考。')
  lines.push('请值班主编严格审核后，方可安排发稿。')
  lines.push('='.repeat(60))

  return lines.join('\n')
}

function buildTimelineForExport(data) {
  const items = []
  const UNCERTAIN_SORT_KEY = '9999-99-99'

  const computeSourceScore = (kind, dateUncertain, dateFound, extra = {}) => {
    let score = 0
    const reasons = []

    if (!dateUncertain && dateFound) {
      score += 20
      reasons.push('时间已确定')
    } else {
      reasons.push('时间不确定')
    }

    if (kind === 'source') {
      if (extra.isEarliest) {
        score += 30
        reasons.push('标记为疑似最早素材')
      }
      if (extra.confidence === 'high') {
        score += 15
        reasons.push('可信度高')
      } else if (extra.confidence === 'medium') {
        score += 8
        reasons.push('可信度中')
      }
    }

    if (kind === 'text') {
      const qc = extra.quotedCount || 0
      if (qc >= 5) {
        score += 15
        reasons.push(`被引用 ${qc} 次，传播度高`)
      } else if (qc >= 2) {
        score += 8
        reasons.push(`被引用 ${qc} 次`)
      }
    }

    if (kind === 'location') {
      if (extra.locConfirmed) {
        score += 25
        reasons.push('地点已核实')
      }
    }

    return { score, reasons }
  }

  if (data.caseInfo?.sources) {
    data.caseInfo.sources.forEach(src => {
      const hasContent = src.url?.trim() || src.title?.trim() || src.description?.trim()
      if (!hasContent) return
      const dateUncertain = !!src.dateUncertain || !src.dateFound
      const { score, reasons } = computeSourceScore('source', dateUncertain, src.dateFound, {
        isEarliest: !!src.isEarliest,
        confidence: src.confidence
      })
      items.push({
        kind: 'source',
        sortKey: dateUncertain ? UNCERTAIN_SORT_KEY : src.dateFound,
        dateUncertain,
        title: `【${src.platform || '未知平台'}】${src.title || '（无标题素材）'}`,
        detail: src.description || src.url || '（无描述）',
        sourceScore: score,
        sourceReasons: reasons
      })
    })
  }

  if (data.caseInfo?.textEvidences) {
    data.caseInfo.textEvidences.forEach(t => {
      if (!t.content?.trim()) return
      const dateUncertain = !!t.dateUncertain || !t.dateFound
      const { score, reasons } = computeSourceScore('text', dateUncertain, t.dateFound, {
        quotedCount: t.quotedCount || 0
      })
      items.push({
        kind: 'text',
        sortKey: dateUncertain ? UNCERTAIN_SORT_KEY : t.dateFound,
        dateUncertain,
        title: `【文字证据】${t.content.slice(0, 32)}${t.content.length > 32 ? '…' : ''}`,
        detail: t.content,
        sourceScore: score,
        sourceReasons: reasons
      })
    })
  }

  if (data.caseInfo?.locations) {
    data.caseInfo.locations.forEach(loc => {
      if (!loc.description?.trim()) return
      const dateUncertain = !!loc.dateUncertain || !loc.dateFound
      const { score, reasons } = computeSourceScore('location', dateUncertain, loc.dateFound, {
        locConfirmed: loc.confirmed
      })
      items.push({
        kind: 'location',
        sortKey: dateUncertain ? UNCERTAIN_SORT_KEY : loc.dateFound,
        dateUncertain,
        title: `📍 ${loc.description}${loc.confirmed ? '（已核实）' : ''}`,
        detail: loc.source || '（无来源标注）',
        sourceScore: score,
        sourceReasons: reasons
      })
    })
  }

  if (data.caseInfo?.parties) {
    data.caseInfo.parties.forEach(p => {
      if (!p.name?.trim()) return
      const dateUncertain = !!p.dateUncertain || !p.dateFound
      items.push({
        kind: 'party',
        sortKey: dateUncertain ? UNCERTAIN_SORT_KEY : p.dateFound,
        dateUncertain,
        title: `👤 ${p.name}${p.role ? `（${p.role}）` : ''}`,
        detail: p.source || '（无来源标注）',
        sourceScore: 0,
        sourceReasons: ['当事人信息，通常不作为内容源头候选']
      })
    })
  }

  items.sort((a, b) => {
    if (a.sortKey === b.sortKey) {
      const order = { source: 0, text: 1, location: 2, party: 3 }
      return order[a.kind] - order[b.kind]
    }
    return a.sortKey < b.sortKey ? -1 : 1
  })

  return items
}
