import { useEffect, useRef, useState } from 'react'
import { explain, type Client } from './api'
import { append, applyStatus, demoChats, finishSend, type Chat } from './chat'

export function useChats(client: Client | null) {
  const [chats, setChats] = useState<Chat[]>(() => (client ? [] : demoChats()))
  const [selected, setSelected] = useState<string | null>(client ? null : '1')
  const active = useRef(selected)
  const [connection, setConnection] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const timers = useRef(new Set<number>())
  const chat = chats.find((c) => c.id === selected)
  const draft = chat ? (drafts[chat.id] ?? '') : ''

  useEffect(() => {
    const ids = timers.current
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [])

  useEffect(() => {
    if (!client) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    let failures = 0
    async function poll(api: Client) {
      try {
        await api.receive(signal, (item) => {
          const current = active.current
          setChats((prev) => ('status' in item ? applyStatus(prev, item) : append(prev, item, current)))
        })
        failures = 0
        setConnection('')
      } catch (err) {
        if (signal.aborted) return
        failures++
        setConnection(explain(err))
      }
      if (!signal.aborted)
        timer = window.setTimeout(
          () => poll(api),
          failures ? Math.min(30000, 1000 * 2 ** failures) : 300,
        )
    }
    void poll(client)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [client])

  function select(id: string | null, phone?: string) {
    active.current = id
    setSelected(id)
    setChats((prev) => {
      if (id && phone && !prev.some((c) => c.id === id)) {
        return [{ id, phone, name: phone, messages: [], unread: 0 }, ...prev]
      }
      return prev.map((c) => (c.id === id ? { ...c, phone: phone ?? c.phone, unread: 0 } : c))
    })
  }

  function demoAfter(delay: number, action: () => void) {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      action()
    }, delay)
    timers.current.add(timer)
  }

  function simulateReply(chatId: string, id: string) {
    demoAfter(300, () => setChats((prev) => applyStatus(prev, { chatId, id, status: 'delivered' })))
    demoAfter(850, () => {
      const current = active.current
      const message = {
        id: crypto.randomUUID(),
        text: 'Сообщение получено! Это автоматический ответ в демочате.',
        mine: false,
        at: Date.now(),
      }
      setChats((prev) =>
        append(applyStatus(prev, { chatId, id, status: 'read' }), { chatId, message }, current),
      )
    })
  }

  async function send() {
    const text = draft.trim()
    if (!chat || chat.sending || !text || text.length > 4000) return
    const chatId = chat.id
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, sending: true, error: '' } : c)))
    try {
      const id = client ? await client.send(chatId, text) : crypto.randomUUID()
      const current = active.current
      const message = { id, text, mine: true, at: Date.now() }
      setChats((prev) => finishSend(prev, { chatId, message }, current))
      setDrafts((prev) => ({ ...prev, [chatId]: '' }))
      if (!client) simulateReply(chatId, id)
    } catch (err) {
      const error = explain(err) + ' Отправка не подтверждена.'
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, error, sending: false, early: undefined } : c)),
      )
    }
  }

  function edit(text: string) {
    if (chat) setDrafts((prev) => ({ ...prev, [chat.id]: text }))
  }
  return { chats, chat, selected, connection, draft, edit, select, send }
}
