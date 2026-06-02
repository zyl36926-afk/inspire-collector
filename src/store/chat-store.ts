import { create } from 'zustand'
import type { Domain, Message, UIState, HistoryItem } from '@/types'

interface ChatState {
  currentDomain: Domain | null
  messages: Message[]
  uiState: UIState
  historyList: HistoryItem[]
  hasUnsavedContent: boolean
  sessionId: string | null

  setDomain: (domain: Domain | null) => void
  addMessage: (msg: Message) => void
  appendToLastAssistant: (chunk: string) => void
  setMessages: (msgs: Message[]) => void
  setUIState: (state: UIState) => void
  setHistoryList: (list: HistoryItem[]) => void
  setUnsaved: (dirty: boolean) => void
  setSessionId: (id: string) => void
  reset: () => void
}

export const useChatStore = create<ChatState>((set) => ({
  currentDomain: null,
  messages: [],
  uiState: 'IDLE',
  historyList: [],
  hasUnsavedContent: false,
  sessionId: null,

  setDomain: (domain) => set({ currentDomain: domain }),
  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg], hasUnsavedContent: true })),
  appendToLastAssistant: (chunk) =>
    set((s) => {
      const msgs = [...s.messages]
      const last = msgs[msgs.length - 1]
      if (last && last.role === 'assistant') {
        msgs[msgs.length - 1] = { ...last, content: last.content + chunk }
      }
      return { messages: msgs }
    }),
  setMessages: (msgs) => set({ messages: msgs }),
  setUIState: (state) => set({ uiState: state }),
  setHistoryList: (list) => set({ historyList: list }),
  setUnsaved: (dirty) => set({ hasUnsavedContent: dirty }),
  setSessionId: (id) => set({ sessionId: id }),
  reset: () =>
    set({
      currentDomain: null,
      messages: [],
      uiState: 'IDLE',
      hasUnsavedContent: false,
      sessionId: null,
    }),
}))
