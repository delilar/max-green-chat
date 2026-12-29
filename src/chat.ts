import type { Message, Incoming, Delivery, StatusEvent } from './api'

export const time = (at: number) =>
  new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })

export type Chat = {
  id: string
  name: string
  phone?: string
  messages: Message[]
  unread: number
  sending?: boolean
  early?: Record<string, Delivery>
  error?: string
}

export function isFailure(status?: Delivery) {
  return (
    status === 'failed' || status === 'suspended' || status === 'noAccount' || status === 'notInGroup'
  )
}

function advance(previous: Delivery | undefined, next: Delivery): Delivery {
  if (previous === 'read' || (previous && isFailure(previous))) return previous
  if (previous === 'delivered' && next !== 'read') return previous
  return next
}

export function applyStatus(chats: Chat[], { chatId, id, status }: StatusEvent) {
  return chats.map((chat) => {
    if (chat.id !== chatId) return chat
    const target = chat.messages.find((m) => m.mine && m.id === id)
    if (target) {
      const updated = advance(target.status, status)
      if (updated === target.status) return chat
      return {
        ...chat,
        messages: chat.messages.map((m) => (m === target ? { ...m, status: updated } : m)),
      }
    }
    // The long poll may return before sendMessage has supplied its identifier.
    if (!chat.sending) return chat
    return { ...chat, early: { ...chat.early, [id]: advance(chat.early?.[id], status) } }
  })
}

export function finishSend(chats: Chat[], item: Incoming, active: string | null) {
  const chat = chats.find((c) => c.id === item.chatId)
  const status = chat?.early?.[item.message.id] ?? 'accepted'
  return append(chats, { ...item, message: { ...item.message, status } }, active).map((c) =>
    c.id === item.chatId ? { ...c, sending: false, early: undefined } : c,
  )
}

export function append(chats: Chat[], { chatId, message, name }: Incoming, active: string | null) {
  const previous = chats.find((c) => c.id === chatId)
  if (previous?.messages.some((m) => m.id === message.id)) return chats
  const next: Chat = {
    ...previous,
    id: chatId,
    name: name || previous?.name || `MAX · ${chatId}`,
    messages: [...(previous?.messages ?? []), message],
    unread: active === chatId ? 0 : (previous?.unread ?? 0) + Number(!message.mine),
  }
  return [next, ...chats.filter((c) => c.id !== chatId)]
}

export function demoChats(): Chat[] {
  const lines = [
    [
      'Аня Морозова',
      'Привет! Ты уже выбрал место для встречи?',
      'Привет! Давай в кофейне у парка?',
      'Там как раз открыли летнюю веранду ☀️',
      'Отличная идея! Во сколько?',
      'В шесть у входа. Удобно?',
      'Да, до встречи! 👋',
    ],
    ['Михаил Орлов', 'Скину ссылку на макет вечером'],
    ['Лиза Волкова', 'Спасибо за рекомендацию!'],
    ['Денис Ким', 'В субботу буду в городе'],
  ]
  return lines.map(([name, ...texts], index) => ({
    id: String(index + 1),
    name,
    unread: index === 1 ? 1 : 0,
    messages: texts.map((text, i) => ({
      id: String(i),
      text,
      mine: [1, 2, 4].includes(i),
      status: [1, 2, 4].includes(i) ? ('read' as const) : undefined,
      at: Date.now() - (texts.length - i + index * 19) * 60000,
    })),
  }))
}
