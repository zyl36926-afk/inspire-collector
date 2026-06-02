'use client'

import { useMemo } from 'react'
import { useChatStore } from '@/store/chat-store'
import { ScrollArea } from '@/components/ui/scroll-area'

export function InspirationCard() {
  const messages = useChatStore((s) => s.messages)
  const currentDomain = useChatStore((s) => s.currentDomain)

  const { coreIdeas, tags, todos, msgCount } = useMemo(() => {
    const ideas: string[] = []
    const tagSet = new Set<string>()
    const todoList: string[] = []

    const assistantMsgs = messages.filter((m) => m.role === 'assistant' && !m.id.startsWith('welcome'))

    for (const msg of assistantMsgs) {
      const lines = msg.content.split('\n')
      for (const line of lines) {
        const trimmed = line.replace(/^[-*]\s*/, '').trim()
        if (!trimmed) continue

        if (/^(核心创意|核心 Idea|创意)[：:]\s*/.test(trimmed)) {
          ideas.push(trimmed.replace(/^(核心创意|核心 Idea|创意)[：:]\s*/, ''))
          continue
        }
        if (/【画面】/.test(line) || /【声音】/.test(line) || /【运镜】/.test(line)) {
          ideas.push(trimmed)
          continue
        }
        if (/^-\s*\[\s*\]/.test(line)) {
          todoList.push(line.replace(/^-\s*\[\s*\]\s*/, '').trim())
          continue
        }
        if (/^#\w+/.test(trimmed)) {
          const m = trimmed.match(/#\w+/g)
          if (m) m.forEach((t) => tagSet.add(t))
        }
        const bolds = trimmed.match(/\*\*(.+?)\*\*/g)
        if (bolds) {
          bolds.forEach((b) => {
            const word = b.replace(/\*\*/g, '').trim()
            if (word.length <= 6) tagSet.add('#' + word)
          })
        }
        if (/^[A-Za-z]+ [0-9]+(th|maj|min|dim|aug)/.test(trimmed)) {
          tagSet.add('#和弦')
        }
      }
    }

    if (ideas.length === 0 && assistantMsgs.length > 0) {
      const last = assistantMsgs[assistantMsgs.length - 1]
      const clean = last.content
        .replace(/#{1,6}\s+\S+/g, '')
        .replace(/\*\*/g, '')
        .replace(/\[.*?\]\(.*?\)/g, '')
        .replace(/\n{2,}/g, '\n')
        .trim()
      const firstLine = clean.split('\n')[0]?.trim()
      if (firstLine && firstLine.length > 0) {
        ideas.push(firstLine.slice(0, 120))
      }
    }

    const userMsgs = messages.filter((m) => m.role === 'user')

    return {
      coreIdeas: Array.from(new Set(ideas)).slice(0, 3),
      tags: Array.from(tagSet).slice(0, 8),
      todos: Array.from(new Set(todoList)).slice(0, 5),
      msgCount: { assistant: assistantMsgs.length, user: userMsgs.length },
    }
  }, [messages])

  const domainName = currentDomain
    ? ({ copywriting: '文案', science: '科研', video: '视频', music: '音乐' } as const)[currentDomain]
    : null

  return (
    <div className="w-[300px] flex-shrink-0 bg-[#111115] border-l border-white/10 flex flex-col h-full">
      <div className="p-4 border-b border-white/10">
        <h3 className="text-sm font-semibold text-[#EDEDED]">灵感卡片</h3>
        {domainName && (
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-[#5E4B8C]">{domainName}</span>
            {msgCount.user > 0 && (
              <span className="text-[10px] text-[#A0A0B0]/50">
                {msgCount.user} 条消息
              </span>
            )}
          </div>
        )}
      </div>
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          <div className="bg-[#1A1A20] rounded-xl p-4">
            <p className="text-xs text-[#A0A0B0] mb-2">核心创意</p>
            {coreIdeas.length > 0 ? (
              <ul className="space-y-1">
                {coreIdeas.map((idea, i) => (
                  <li key={i} className="text-sm text-[#EDEDED] leading-relaxed">
                    💡 {idea}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#A0A0B0]/50">
                {currentDomain ? '开始对话，创意将出现在这里' : '选择一个领域开始创作'}
              </p>
            )}
          </div>

          {tags.length > 0 && (
            <div className="bg-[#1A1A20] rounded-xl p-4">
              <p className="text-xs text-[#A0A0B0] mb-2">标签</p>
              <div className="flex flex-wrap gap-1">
                {tags.map((tag, i) => (
                  <span
                    key={i}
                    className="text-xs text-[#5E4B8C] bg-[#5E4B8C]/10 px-2 py-0.5 rounded-full"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {todos.length > 0 && (
            <div className="bg-[#1A1A20] rounded-xl p-4">
              <p className="text-xs text-[#A0A0B0] mb-2">待办事项</p>
              <ul className="space-y-1">
                {todos.map((todo, i) => (
                  <li key={i} className="text-xs text-[#EDEDED] flex items-start gap-1">
                    <span className="text-[#5E4B8C] mt-0.5">☐</span>
                    <span>{todo}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}