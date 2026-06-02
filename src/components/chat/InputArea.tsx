'use client'

import { useState, useRef, useEffect } from 'react'
import { useChatStore } from '@/store/chat-store'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { DOMAIN_LABELS, type Domain } from '@/types'

const SAVE_KEYWORDS = ['保存吧', '先聊到这', '可以了', '再见', '归档', '保存']

interface InputAreaProps {
  onSend: (text: string, isSaveIntent?: boolean) => void
  onSave: () => void
  onStop?: () => void
}

export function InputArea({ onSend, onSave, onStop }: InputAreaProps) {
  const [text, setText] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const isComposingRef = useRef(false)
  const suppressEnterRef = useRef(false)
  const currentDomain = useChatStore((s) => s.currentDomain)
  const uiState = useChatStore((s) => s.uiState)
  const hasUnsavedContent = useChatStore((s) => s.hasUnsavedContent)

  useEffect(() => {
    const ta = textareaRef.current
    if (ta) {
      ta.style.height = 'auto'
      ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'
    }
  }, [text])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.repeat) {
      // Suppress Enter that immediately follows IME composition commit
      // (compositionend fires before keydown on some IMEs/browsers)
      if (suppressEnterRef.current) {
        suppressEnterRef.current = false
        e.preventDefault()
        return
      }
      if (!isComposingRef.current) {
        e.preventDefault()
        handleSend()
      }
    } else {
      suppressEnterRef.current = false
    }
  }

  const handleCompositionStart = () => {
    isComposingRef.current = true
  }

  const handleCompositionEnd = () => {
    isComposingRef.current = false
    suppressEnterRef.current = true
    // Auto-cleanup: if no Enter keydown follows (e.g. on systems where
    // keydown fires before compositionend), clear the flag after a tick.
    setTimeout(() => { suppressEnterRef.current = false }, 0)
  }

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    setText(value)
    if (value.endsWith('@')) {
      setShowMenu(true)
    } else {
      setShowMenu(false)
    }
  }

  const handleDomainSelect = (domain: Domain) => {
    setText((prev) => prev.replace(/@$/, `@${DOMAIN_LABELS[domain]} `))
    setShowMenu(false)
    textareaRef.current?.focus()
  }

  const handleSend = () => {
    if (!text.trim() || uiState !== 'IDLE') return
    const trimmed = text.trim()
    const isSave = SAVE_KEYWORDS.some((kw) => trimmed.includes(kw))
    onSend(trimmed, isSave)
    setText('')
  }

  return (
    <div className="border-t border-white/10 p-4 bg-[#0A0A0F]">
      <div className="max-w-[820px] mx-auto">
        {showMenu && currentDomain && (
          <div className="mb-2 p-2 bg-[#1A1A20] border border-white/10 rounded-xl backdrop-blur-md">
            <p className="text-xs text-[#A0A0B0] mb-1 px-2">切换领域：</p>
            <div className="flex gap-1">
              {Object.entries(DOMAIN_LABELS)
                .filter(([key]) => key !== currentDomain)
                .map(([key, label]) => (
                  <Button
                    key={key}
                    variant="ghost"
                    size="sm"
                    className="text-xs text-[#A0A0B0] hover:text-[#EDEDED]"
                    onClick={() => handleDomainSelect(key as Domain)}
                  >
                    {label}
                  </Button>
                ))}
            </div>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <Textarea
            ref={textareaRef}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            placeholder="输入你的灵感..."
            className="flex-1 min-h-[44px] max-h-[200px] bg-[#1A1A20] border-white/10 text-[#EDEDED] placeholder:text-[#A0A0B0]/50 rounded-xl resize-none px-4 py-3 text-sm focus-visible:ring-[#5E4B8C] focus-visible:shadow-[0_1px_0_0_#5E4B8C]"
            disabled={uiState !== 'IDLE'}
          />
          <div className="flex gap-2">
            {uiState === 'WAITING' || uiState === 'STREAMING' ? (
              <Button
                size="icon"
                className="h-11 w-11 rounded-xl bg-red-500/80 hover:bg-red-500 text-white transition-all"
                onClick={() => onStop?.()}
              >
                ■
              </Button>
            ) : (
              <Button
                size="icon"
                className="h-11 w-11 rounded-xl bg-[#5E4B8C] hover:bg-[#5E4B8C]/80 text-white transition-all hover:scale-105"
                onClick={handleSend}
                disabled={!text.trim()}
              >
                ↑
              </Button>
            )}
            {currentDomain && (
              <Button
                variant="outline"
                className="h-11 rounded-xl border-[#5E4B8C]/30 text-[#5E4B8C] hover:bg-[#5E4B8C]/10 disabled:opacity-30 px-3 text-xs"
                onClick={() => onSave()}
                disabled={!hasUnsavedContent || uiState === 'SAVING'}
              >
                {uiState === 'SAVING' ? '保存中…' : '保存'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
