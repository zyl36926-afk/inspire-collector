'use client'

import { useEffect, useRef, useState } from 'react'
import { useChatStore } from '@/store/chat-store'
import { DomainSidebar } from '@/components/layout/DomainSidebar'
import { ChatMessageList } from '@/components/chat/ChatMessageList'
import { InputArea } from '@/components/chat/InputArea'
import { InspirationCard } from '@/components/domain/InspirationCard'
import { HistoryLoadCard } from '@/components/chat/HistoryLoadCard'
import { Button } from '@/components/ui/button'
import { ToastContainer, toast } from '@/components/ui/toast'
import { DOMAIN_LABELS, type Domain, type Message } from '@/types'

export default function Home() {
  const currentDomain = useChatStore((s) => s.currentDomain)
  const messages = useChatStore((s) => s.messages)
  const addMessage = useChatStore((s) => s.addMessage)
  const appendToLastAssistant = useChatStore((s) => s.appendToLastAssistant)
  const setUIState = useChatStore((s) => s.setUIState)
  const setDomain = useChatStore((s) => s.setDomain)
  const setMessages = useChatStore((s) => s.setMessages)
  const setHistoryList = useChatStore((s) => s.setHistoryList)
  const setUnsaved = useChatStore((s) => s.setUnsaved)
  const setSessionId = useChatStore((s) => s.setSessionId)
  const hasUnsavedContent = useChatStore((s) => s.hasUnsavedContent)
  const reset = useChatStore((s) => s.reset)

  const [showHistoryCard, setShowHistoryCard] = useState(false)
  const [pendingDomain, setPendingDomain] = useState<Domain | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const pendingUserTextRef = useRef('')

  useEffect(() => {
    fetch('/api/memory?action=list')
      .then((r) => r.json())
      .then((data) => setHistoryList(data.list || []))
      .catch(console.error)
  }, [setHistoryList])

  const handleHistoryLoad = async (category: Domain) => {
    setMessages([])
    setUnsaved(false)
    setDomain(category)
    setPendingDomain(category)
    setSessionId(`${category}-${Date.now()}`)
    setShowHistoryCard(true)
  }

  const handleLoadHistory = async () => {
    if (!pendingDomain) return
    setShowHistoryCard(false)

    const res = await fetch(`/api/memory?category=${pendingDomain}`)
    const data = await res.json()
    const historyInjected = data.content && data.content !== '暂无历史灵感记录。'
      ? `【历史灵感参考】\n${data.content.slice(0, 1500)}`
      : ''

    if (historyInjected) {
      addMessage({
        id: `system-history`,
        role: 'system',
        content: historyInjected,
        timestamp: Date.now(),
      })
    }

    addWelcomeMessage(pendingDomain)
    forwardPendingText()
  }

  const handleSkipHistory = () => {
    if (!pendingDomain) return
    setShowHistoryCard(false)
    addWelcomeMessage(pendingDomain)
    forwardPendingText()
  }

  const forwardPendingText = () => {
    const text = pendingUserTextRef.current
    if (!text) return
    pendingUserTextRef.current = ''
    sendToDomainAgent(text)
  }

  const sendToDomainAgent = async (text: string) => {
    const domain = useChatStore.getState().currentDomain
    if (!domain) return

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }
    addMessage(userMsg)
    setUIState('WAITING')

    abortRef.current?.abort()
    abortRef.current = new AbortController()
    const signal = abortRef.current.signal

    let chatRes: Response
    try {
      chatRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...useChatStore.getState().messages],
          domain,
        }),
        signal,
      })
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
      setUIState('IDLE')
      return
    }

    setUIState('STREAMING')
    const reader = chatRes.body?.getReader()
    if (!reader) return

    addMessage({
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    })

    const decoder = new TextDecoder()
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value)
        const lines = chunk.split('\n').filter((l) => l.startsWith('data: '))
        for (const line of lines) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          try {
            const parsed = JSON.parse(data)
            const content = parsed.choices?.[0]?.delta?.content || ''
            if (content) appendToLastAssistant(content)
          } catch {
            // SSE data parsing continues
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
    setUIState('IDLE')
    setUnsaved(true)
  }

  const addWelcomeMessage = (domain: Domain) => {
    const greetings: Record<Domain, string> = {
      copywriting: '已为你连线文案创意智能体 ✍',
      science: '已为你连线科研创意智能体 🔬',
      video: '已为你连线视频创意智能体 🎬',
      music: '已为你连线音乐创意智能体 🎵',
    }
    addMessage({
      id: `welcome-${Date.now()}`,
      role: 'assistant',
      content: greetings[domain],
      timestamp: Date.now(),
    })
  }

  const handleSend = async (text: string, isSaveIntent?: boolean) => {
    // @主智能体/@主菜单 → 返回主菜单
    if (/@(主智能体|主菜单)/.test(text)) {
      reset()
      return
    }
    if (isSaveIntent && currentDomain && hasUnsavedContent) {
      handleSave()
      return
    }
    if (!currentDomain) {
      classifyAndRoute(text)
      return
    }

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }
    addMessage(userMsg)
    setUIState('WAITING')

    abortRef.current?.abort()
    abortRef.current = new AbortController()
    const signal = abortRef.current.signal

    let chatRes: Response
    try {
      chatRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg],
          domain: currentDomain,
        }),
        signal,
      })
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
      setUIState('IDLE')
      return
    }

    setUIState('STREAMING')
    const reader = chatRes.body?.getReader()
    if (!reader) return

    addMessage({
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    })

    const decoder = new TextDecoder()
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value)
        const lines = chunk.split('\n').filter((l) => l.startsWith('data: '))
        for (const line of lines) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          try {
            const parsed = JSON.parse(data)
            const content = parsed.choices?.[0]?.delta?.content || ''
            if (content) appendToLastAssistant(content)
          } catch {
            // SSE data parsing continues
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
    setUIState('IDLE')
    setUnsaved(true)
  }

  const classifyAndRoute = async (text: string, isSaveIntent?: boolean) => {
    if (isSaveIntent) return
    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }
    addMessage(userMsg)
    setUIState('WAITING')

    abortRef.current?.abort()
    abortRef.current = new AbortController()
    const signal = abortRef.current.signal

    let chatRes: Response
    try {
      chatRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [userMsg],
          domain: 'master',
        }),
        signal,
      })
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
      setUIState('IDLE')
      return
    }

    setUIState('STREAMING')
    const reader = chatRes.body?.getReader()
    if (!reader) return

    addMessage({
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    })

    const decoder = new TextDecoder()
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value)
        const lines = chunk.split('\n').filter((l) => l.startsWith('data: '))
        for (const line of lines) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          try {
            const parsed = JSON.parse(data)
            // 主智能体路由事件
            if (parsed.type === 'route' && parsed.domain) {
              setUIState('IDLE')
              setMessages([])
              setUnsaved(false)
              pendingUserTextRef.current = text
              handleHistoryLoad(parsed.domain as Domain)
              return
            }
            const content = parsed.choices?.[0]?.delta?.content || ''
            if (content) appendToLastAssistant(content)
          } catch {
            // SSE data parsing continues
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
    setUIState('IDLE')
  }

  const handleSave = async (overrideCategory?: string) => {
    const saveCategory = overrideCategory || currentDomain
    if (!saveCategory || !hasUnsavedContent) return
    setUIState('SAVING')

    const chatContent = messages
      .filter((m) => m.role !== 'system')
      .map((m) => `[${m.role === 'user' ? '用户' : 'Agent'}] ${m.timestamp}: ${m.content}`)
      .join('\n')

    try {
      console.log('Saving to', saveCategory, 'content length:', chatContent.length)
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: saveCategory,
          content: chatContent,
          messages: messages.filter((m) => m.role !== 'system'),
          summary: '',
          theme: `灵感对话-${new Date().toISOString().slice(0, 10)}`,
        }),
      })
      console.log('Save response status:', res.status)
      const data = await res.json()
      console.log('Save response data:', data)
      if (data.success) {
        setUnsaved(false)
        toast('保存成功', 'success')
        const histRes = await fetch('/api/memory?action=list')
        const histData = await histRes.json()
        setHistoryList(histData.list || [])
      } else {
        toast('保存失败：' + JSON.stringify(data), 'error')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误'
      toast('保存失败：' + msg, 'error')
      console.error('Save failed:', err)
    }
    setUIState('IDLE')
  }

  const handleSaveRef = useRef(handleSave)
  handleSaveRef.current = handleSave

  const handleStop = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setUIState('IDLE')
  }

  // 保存并切换领域的事件监听
  useEffect(() => {
    const handler = (e: Event) => {
      const targetDomain = (e as CustomEvent).detail as Domain | null | undefined
      if (targetDomain === null) {
        if (hasUnsavedContent) {
          handleSaveRef.current().then(() => reset())
        } else {
          reset()
        }
        return
      }
      if (!targetDomain) {
        reset()
        return
      }
      setMessages([])
      setUnsaved(false)
      if (hasUnsavedContent) {
        handleSaveRef.current().then(() => handleHistoryLoad(targetDomain))
      } else {
        handleHistoryLoad(targetDomain)
      }
    }
    window.addEventListener('save-and-switch', handler)
    return () => window.removeEventListener('save-and-switch', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUnsavedContent])

  return (
    <div className="flex h-screen bg-[#0A0A0F]">
      <ToastContainer />
      <DomainSidebar onHistoryLoad={handleHistoryLoad} />

      <div className="flex-1 flex flex-col min-w-0">
        {!currentDomain && !showHistoryCard && messages.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-lg">
              <h1 className="text-3xl font-bold text-[#EDEDED] mb-4">
                不凡灵感收集器
              </h1>
              <p className="text-[#A0A0B0] mb-8 leading-relaxed">
                选择一个领域，开始你的灵感之旅。<br />
                文案 · 科研 · 视频 · 音乐
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
                {(Object.entries(DOMAIN_LABELS) as [Domain, string][]).map(
                  ([key, label]) => (
                    <Button
                      key={key}
                      variant="outline"
                      className="h-20 border-white/10 text-[#EDEDED] hover:bg-[#1A1A20] hover:border-[#5E4B8C]/50 rounded-xl flex flex-col gap-1"
                      onClick={() => handleHistoryLoad(key)}
                    >
                      <span className="text-lg">
                        {key === 'copywriting' ? '✍' : key === 'science' ? '🔬' : key === 'video' ? '🎬' : '🎵'}
                      </span>
                      <span className="text-sm">{label}</span>
                    </Button>
                  )
                )}
              </div>
            </div>
          </div>
        ) : showHistoryCard && pendingDomain ? (
          <div className="flex-1 flex items-center justify-center px-6 pt-4">
            <HistoryLoadCard
              onLoad={handleLoadHistory}
              onSkip={handleSkipHistory}
            />
          </div>
        ) : (
          <ChatMessageList />
        )}
        <InputArea onSend={handleSend} onSave={handleSave} onStop={handleStop} />
      </div>

      <InspirationCard />
    </div>
  )
}
