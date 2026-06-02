import * as fs from 'fs/promises'
import * as path from 'path'
import type { Domain, InspirationEntry } from '@/types'

const MEMORY_ROOT = path.join(process.cwd(), 'memory')

function categoryPath(category: Domain): string {
  return path.join(MEMORY_ROOT, category)
}

export async function ensureMemoryDir(): Promise<void> {
  const dirs = ['copywriting', 'science', 'video', 'music']
  for (const d of dirs) {
    await fs.mkdir(path.join(MEMORY_ROOT, d), { recursive: true })
  }
}

export async function readConMemory(category: Domain): Promise<string> {
  try {
    const p = path.join(categoryPath(category), 'con-memory.md')
    return await fs.readFile(p, 'utf-8')
  } catch {
    return '暂无历史灵感记录。'
  }
}

export async function appendAllMemory(category: Domain, content: string): Promise<string> {
  const dir = categoryPath(category)
  await fs.mkdir(dir, { recursive: true })
  const p = path.join(dir, 'all-memory.md')
  const block = `\n\n---\n${content}`
  await fs.appendFile(p, block, 'utf-8')
  return '已保存完整对话'
}

export async function appendConMemory(category: Domain, summary: string): Promise<string> {
  const dir = categoryPath(category)
  await fs.mkdir(dir, { recursive: true })
  const p = path.join(dir, 'con-memory.md')
  const block = `\n\n---\n${summary}`
  await fs.appendFile(p, block, 'utf-8')
  return '已保存灵感摘要'
}

export async function searchInspiration(query: string, category?: Domain): Promise<InspirationEntry[]> {
  const results: InspirationEntry[] = []
  const categories = category ? [category] : (['copywriting', 'science', 'video', 'music'] as Domain[])

  for (const cat of categories) {
    const entries = await parseConMemory(cat)
    for (const entry of entries) {
      if (entry.status === '已丢弃') continue
      const searchText = `${entry.coreIdea} ${entry.tags.join(' ')}`.toLowerCase()
      if (searchText.includes(query.toLowerCase())) {
        results.push(entry)
      }
    }
  }
  return results.slice(0, 5)
}

export async function appendCorrectionLog(entry: Record<string, string>): Promise<string> {
  const logPath = path.join(MEMORY_ROOT, 'correction_log.jsonl')
  await fs.mkdir(MEMORY_ROOT, { recursive: true })
  const line = JSON.stringify({ ...entry, timestamp: new Date().toISOString() }) + '\n'
  await fs.appendFile(logPath, line, 'utf-8')
  return '日志已记录'
}

export async function appendUsageLog(record: string): Promise<void> {
  const p = path.join(MEMORY_ROOT, 'master_usage_log.md')
  await fs.mkdir(MEMORY_ROOT, { recursive: true })
  await fs.appendFile(p, record + '\n', 'utf-8')
}

export async function getHistoryList(): Promise<{ id: string; date: string; category: Domain; theme: string }[]> {
  const results: { id: string; date: string; category: Domain; theme: string }[] = []
  for (const cat of ['copywriting', 'science', 'video', 'music'] as Domain[]) {
    const entries = await parseConMemory(cat)
    for (const entry of entries) {
      if (entry.status !== '已丢弃') {
        results.push({
          id: `${entry.date} - ${entry.theme}`,
          date: entry.date,
          category: entry.category,
          theme: entry.theme,
        })
      }
    }
  }
  results.sort((a, b) => b.date.localeCompare(a.date))
  return results
}

async function parseConMemory(category: Domain): Promise<InspirationEntry[]> {
  try {
    const content = await readConMemory(category)
    const entries: InspirationEntry[] = []
    const blocks = content.split('---').filter(b => b.trim())

    for (const block of blocks) {
      const titleMatch = block.match(/## \[(\d{4}-\d{2}-\d{2})\]\s+(\w+)\s*-\s*(.+)/)
      if (!titleMatch) continue
      const date = titleMatch[1]
      const cat = titleMatch[2] as Domain
      const theme = titleMatch[3].trim()

      const coreMatch = block.match(/\*\*核心创意\*\*：(.+)/)
      const discussionMatch = block.match(/\*\*关键讨论脉络\*\*：([\s\S]*?)(?=\*\*最终)/)
      const finalMatch = block.match(/\*\*最终产出核心\*\*：(.+)/)
      const nextMatch = block.match(/\*\*下一步\/待办方向\*\*：([\s\S]*?)(?=<标签|$)/)
      const tagsMatch = block.match(/<标签：(.+)>/)
      const relatedMatch = block.match(/<关联：(.+)>/)
      const statusMatch = block.match(/<状态：(.+)>/)

      const discussionPoints = discussionMatch
        ? discussionMatch[1].split('\n').map(l => l.replace(/^- /, '').trim()).filter(Boolean)
        : []

      const nextSteps = nextMatch
        ? nextMatch[1].split('\n').map(l => l.replace(/^- \[ \] /, '').trim()).filter(Boolean)
        : []

      entries.push({
        date,
        category: cat,
        theme,
        coreIdea: coreMatch?.[1]?.trim() ?? '',
        discussionPoints,
        finalOutput: finalMatch?.[1]?.trim() ?? '',
        nextSteps,
        tags: tagsMatch ? tagsMatch[1].split('#').map(t => t.trim()).filter(Boolean) : [],
        related: relatedMatch ? relatedMatch[1].split('，').map(r => r.trim()).filter(Boolean) : [],
        status: (statusMatch?.[1]?.trim() as '有效' | '已丢弃') ?? '有效',
      })
    }
    return entries
  } catch {
    return []
  }
}
