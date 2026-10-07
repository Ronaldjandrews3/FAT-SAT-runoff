import { create } from 'zustand'

interface ToastAction {
  label: string
  run: () => void
}

interface ToastState {
  toasts: { id: number; text: string; action?: ToastAction }[]
  push: (text: string, action?: ToastAction) => void
  dismiss: (id: number) => void
}

let toastId = 0
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (text, action) => {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, action }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), action ? 6000 : 3200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = (text: string, action?: ToastAction) => useToasts.getState().push(text, action)
