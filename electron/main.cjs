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
  const result = await dialog.showSaveDialog({
    title: '导出核查报告',
    defaultPath: `核查报告_${new Date().toISOString().slice(0, 10)}.json`,
    filters: [
      { name: 'JSON 文件', extensions: ['json'] },
      { name: '文本文件', extensions: ['txt'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  })

  if (!result.canceled && result.filePath) {
    const ext = path.extname(result.filePath).toLowerCase()
    let content = ''
    
    if (ext === '.json') {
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
