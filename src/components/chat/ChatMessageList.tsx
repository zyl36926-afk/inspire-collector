'use client'

import { useEffect, useRef } from 'react'
import { useChatStore } from '@/store/chat-store'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const markdownComponents: Components = {
  table({ children }) {
    return (
      <div className="overflow-x-auto my-2">
        <table className="min-w-full border-collapse border border-white/10 text-sm">
          {children}
        </table>
      </div>
    )
  },
}

function ThinkingIndicator({ label }: { label: string }) {
  return (
    <div className="flex gap-3">
      <Avatar className="w-8 h-8 flex-shrink-0 bg-gradient-to-br from-[#5E4B8C] to-purple-600 flex items-center justify-center text-xs text-white">
        AI
      </Avatar>
      <div className="bg-[#1A1A20] rounded-2xl rounded-bl-md px-4 py-2.5 flex items-center gap-2">
        <span className="w-1.5 h-1.5 bg-[#5E4B8C] rounded-full animate-pulse" />
        <span className="text-xs text-[#A0A0B0]">{label}</span>
      </div>
    </div>
  )
}

function StreamDots() {
  return (
    <div className="flex gap-3">
      <Avatar className="w-8 h-8 flex-shrink-0 bg-gradient-to-br from-[#5E4B8C] to-purple-600 flex items-center justify-center text-xs text-white">
        AI
      </Avatar>
      <div className="bg-[#1A1A20] rounded-2xl rounded-bl-md px-4 py-2.5">
        <span className="inline-flex gap-1">
          <span className="w-1.5 h-1.5 bg-[#5E4B8C] rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-1.5 h-1.5 bg-[#5E4B8C] rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-1.5 h-1.5 bg-[#5E4B8C] rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </span>
      </div>
    </div>
  )
}

export function ChatMessageList() {
  const messages = useChatStore((s) => s.messages)
  const uiState = useChatStore((s) => s.uiState)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, uiState])

  return (
    <ScrollArea className="flex-1 px-6 py-4">
      <div className="max-w-[820px] mx-auto space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              'flex gap-3',
              msg.role === 'user' ? 'justify-end' : 'justify-start'
            )}
          >
            {msg.role === 'assistant' && (
              <Avatar className="w-8 h-8 flex-shrink-0 bg-gradient-to-br from-[#5E4B8C] to-purple-600 flex items-center justify-center text-xs text-white">
                AI
              </Avatar>
            )}
            <div
              className={cn(
                'max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed overflow-hidden',
                msg.role === 'user'
                  ? 'bg-[#5E4B8C] text-white rounded-br-md'
                  : 'bg-[#1A1A20] text-[#EDEDED] rounded-bl-md'
              )}
            >
              <div className="prose prose-invert prose-sm max-w-none prose-headings:text-[#EDEDED] prose-a:text-[#5E4B8C] prose-code:text-[#A0A0B0] prose-pre:bg-black/30 prose-pre:border prose-pre:border-white/5 prose-pre:rounded-lg prose-td:border prose-td:border-white/10 prose-td:px-3 prose-td:py-1.5 prose-th:border prose-th:border-white/10 prose-th:px-3 prose-th:py-1.5 prose-th:bg-white/5">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={markdownComponents}
                >
                  {msg.content}
                </ReactMarkdown>
              </div>
            </div>
            {msg.role === 'user' && (
              <Avatar className="w-8 h-8 flex-shrink-0 bg-[#2A2A30] flex items-center justify-center text-xs text-[#A0A0B0]">
                U
              </Avatar>
            )}
          </div>
        ))}
        {uiState === 'WAITING' && <ThinkingIndicator label="思考中…" />}
        {uiState === 'STREAMING' && <StreamDots />}
        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  )
}
