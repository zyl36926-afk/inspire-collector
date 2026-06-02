'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

interface HistoryLoadCardProps {
  onLoad: () => void
  onSkip: () => void
}

export function HistoryLoadCard({ onLoad, onSkip }: HistoryLoadCardProps) {
  const [countdown, setCountdown] = useState(10)

  useEffect(() => {
    if (countdown <= 0) {
      onSkip()
      return
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown, onSkip])

  return (
    <div className="flex justify-center my-4">
      <div className="bg-[#1A1A20] border border-[#5E4B8C]/30 rounded-2xl p-4 max-w-md w-full">
        <p className="text-sm text-[#EDEDED] mb-3">
          发现你之前有相关灵感，需要加载最近参考吗？
        </p>
        <p className="text-xs text-[#A0A0B0] mb-3">
          {countdown > 0 ? `${countdown}秒后自动跳过` : '即将跳过...'}
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            className="bg-[#5E4B8C] hover:bg-[#5E4B8C]/80 text-white rounded-xl"
            onClick={onLoad}
          >
            加载
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-[#A0A0B0] hover:text-[#EDEDED] rounded-xl"
            onClick={onSkip}
          >
            跳过
          </Button>
        </div>
      </div>
    </div>
  )
}
