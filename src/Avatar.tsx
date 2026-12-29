import type { Chat } from './chat'

export function Avatar({ chat }: { chat: Chat }) {
  const initials = chat.name.startsWith('+')
    ? chat.phone?.slice(-2)
    : chat.name
        .split(' ')
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
  return (
    <span aria-hidden className={`avatar color-${Number(chat.id.slice(-2)) % 5}`}>
      {initials}
    </span>
  )
}
