'use client'

import { useState } from 'react'
import { useChatStore } from '@/store/chat-store'
import { DOMAIN_LABELS, type Domain } from '@/types'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const DOMAIN_ICONS: Record<Domain, string> = {
  copywriting: '✍',
  science: '🔬',
  video: '🎬',
  music: '🎵',
}

interface DomainSidebarProps {
  onHistoryLoad: (category: Domain) => void
}

export function DomainSidebar({ onHistoryLoad }: DomainSidebarProps) {
  const currentDomain = useChatStore((s) => s.currentDomain)
  const setDomain = useChatStore((s) => s.setDomain)
  const historyList = useChatStore((s) => s.historyList)
  const hasUnsavedContent = useChatStore((s) => s.hasUnsavedContent)
  const setMessages = useChatStore((s) => s.setMessages)
  const setUnsaved = useChatStore((s) => s.setUnsaved)
  const reset = useChatStore((s) => s.reset)
  const [showDialog, setShowDialog] = useState(false)
  const [pendingDomain, setPendingDomain] = useState<Domain | null>(null)

  const domains = Object.entries(DOMAIN_LABELS) as [Domain, string][]

  const handleDomainClick = (domain: Domain) => {
    if (hasUnsavedContent && domain !== currentDomain) {
      setPendingDomain(domain)
      setShowDialog(true)
    } else {
      doSwitch(domain)
    }
  }

  const doSwitch = (domain: Domain) => {
    setDomain(domain)
    onHistoryLoad(domain)
  }

  const handleSaveAndSwitch = async () => {
    setShowDialog(false)
    if (!pendingDomain) {
      // 返回主菜单：保存后重置
      window.dispatchEvent(new CustomEvent('save-and-switch', { detail: null }))
    } else {
      window.dispatchEvent(new CustomEvent('save-and-switch', { detail: pendingDomain }))
    }
  }

  const handleSwitchWithoutSave = () => {
    setShowDialog(false)
    setMessages([])
    setUnsaved(false)
    if (pendingDomain) {
      doSwitch(pendingDomain)
    } else {
      reset()
    }
  }

  return (
    <div className="w-[280px] flex-shrink-0 bg-[#111115] border-r border-white/10 flex flex-col h-full">
      <div className="p-4 border-b border-white/10">
        <h1 className="text-lg font-semibold text-[#EDEDED]">灵感收集器</h1>
        <p className="text-xs text-[#A0A0B0] mt-1">Inspire Collector</p>
      </div>

      <div className="p-3 space-y-1">
        <p className="text-xs text-[#A0A0B0] px-2 mb-2">领域</p>
        {domains.map(([key, label]) => (
          <Button
            key={key}
            variant="ghost"
            className={cn(
              'w-full justify-start gap-3 text-sm h-10 px-3 rounded-lg',
              currentDomain === key
                ? 'bg-[#5E4B8C]/20 text-[#5E4B8C]'
                : 'text-[#A0A0B0] hover:text-[#EDEDED] hover:bg-white/5'
            )}
            onClick={() => handleDomainClick(key)}
          >
            <span>{DOMAIN_ICONS[key]}</span>
            <span>{label}</span>
          </Button>
        ))}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="mx-3 text-[#A0A0B0] hover:text-[#EDEDED] justify-start"
        onClick={() => {
          if (hasUnsavedContent) {
            setPendingDomain(null)
            setShowDialog(true)
          } else {
            reset()
          }
        }}
      >
        ← 返回主菜单
      </Button>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="bg-[#1A1A20] border-white/10 text-[#EDEDED]">
          <DialogHeader>
            <DialogTitle>未保存的灵感</DialogTitle>
            <DialogDescription className="text-[#A0A0B0]">
              当前灵感尚未保存，是否保存后再切换？
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="border-white/10 text-[#A0A0B0] hover:text-[#EDEDED]"
              onClick={handleSwitchWithoutSave}
            >
              不保存
            </Button>
            <Button
              variant="outline"
              className="border-white/10 text-[#A0A0B0] hover:text-[#EDEDED]"
              onClick={() => setShowDialog(false)}
            >
              取消
            </Button>
            <Button
              className="bg-[#5E4B8C] hover:bg-[#5E4B8C]/80 text-white"
              onClick={handleSaveAndSwitch}
            >
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex-1 p-3">
        <p className="text-xs text-[#A0A0B0] px-2 mb-2">历史灵感</p>
        <ScrollArea className="h-[calc(100%-2rem)]">
          {historyList.length === 0 ? (
            <p className="text-xs text-[#A0A0B0]/50 px-2">暂无历史记录</p>
          ) : (
            <div className="space-y-1">
              {historyList.slice(0, 10).map((item) => (
                <button
                  key={item.id}
                  className="w-full text-left px-2 py-1.5 rounded-md hover:bg-white/5 text-xs text-[#A0A0B0] hover:text-[#EDEDED] transition-colors"
                  onClick={() => onHistoryLoad(item.category)}
                >
                  <span className="mr-1">{DOMAIN_ICONS[item.category]}</span>
                  <span>{item.theme}</span>
                  <span className="block text-[10px] text-[#A0A0B0]/50">{item.date}</span>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  )
}
