'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

interface ToastData {
  id: number
  message: string
  type: 'success' | 'error'
}

let toastId = 0
let addToastFn: ((t: ToastData) => void) | null = null

export function toast(message: string, type: 'success' | 'error' = 'success') {
  addToastFn?.({ id: ++toastId, message, type })
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastData[]>([])

  useEffect(() => {
    addToastFn = (t) => {
      setToasts((prev) => [...prev, t])
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id))
      }, 3000)
    }
    return () => { addToastFn = null }
  }, [])

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'px-4 py-2.5 rounded-xl text-sm shadow-lg animate-in slide-in-from-top-2 transition-all',
            t.type === 'success'
              ? 'bg-green-600/90 text-white'
              : 'bg-red-600/90 text-white'
          )}
        >
          {t.type === 'success' ? '✓ ' : '✗ '}
          {t.message}
        </div>
      ))}
    </div>
  )
}