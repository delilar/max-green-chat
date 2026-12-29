import type { Message, Incoming } from './api'

export type Chat = {
  id: string
  name: string
  phone?: string
  messages: Message[]
  unread: number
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
      at: Date.now() - (texts.length - i + index * 19) * 60000,
    })),
  }))
}
