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
    lines.push('')
  }
  
  if (data.checklist) {
    lines.push('【核查清单】')
    if (data.checklist.earliestSources?.length) {
      lines.push('  ■ 最早出现的素材版本:')
      data.checklist.earliestSources.forEach((s, i) => lines.push(`    ${i + 1}. ${s}`))
    }
    if (data.checklist.repeatedClaims?.length) {
      lines.push('  ■ 被多次引用的说法:')
      data.checklist.repeatedClaims.forEach((c, i) => lines.push(`    ${i + 1}. ${c}`))
    }
    if (data.checklist.unconfirmed?.length) {
      lines.push('  ■ 尚未确认的时间地点:')
      data.checklist.unconfirmed.forEach((u, i) => lines.push(`    ${i + 1}. ${u}`))
    }
    if (data.checklist.sourcesToContact?.length) {
      lines.push('  ■ 需要联系的官方/现场来源:')
      data.checklist.sourcesToContact.forEach((s, i) => lines.push(`    ${i + 1}. ${s}`))
    }
    lines.push('')
  }
  
  if (data.interviewGuide) {
    lines.push('【采访提纲】')
    if (data.interviewGuide.confirmed?.length) {
      lines.push('  □ 事实已确认（作为背景）:')
      data.interviewGuide.confirmed.forEach((q, i) => lines.push(`    ${i + 1}. ${q}`))
    }
    if (data.interviewGuide.pending?.length) {
      lines.push('  □ 疑点待核实:')
      data.interviewGuide.pending.forEach((q, i) => lines.push(`    ${i + 1}. ${q}`))
    }
    if (data.interviewGuide.misleading?.length) {
      lines.push('  □ 容易引发误读（需特别说明）:')
      data.interviewGuide.misleading.forEach((q, i) => lines.push(`    ${i + 1}. ${q}`))
    }
    lines.push('')
  }
  
  lines.push('='.repeat(60))
  lines.push('本报告由热点溯源助手生成，仅供编辑部内部参考。')
  lines.push('请记者务必完成实地核查后，方可发布报道。')
  lines.push('='.repeat(60))
  
  return lines.join('\n')
}
