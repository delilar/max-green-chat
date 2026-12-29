import { useLayoutEffect, useRef } from 'react'
import { LoaderCircle, SendHorizontal } from 'lucide-react'
import type { Chat } from './chat'

export function Composer({
  chat,
  draft,
  edit,
  send,
}: {
  chat: Chat
  draft: string
  edit: (text: string) => void
  send: () => void
}) {
  const composer = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const area = composer.current
    if (!area) return
    area.style.height = 'auto'
    area.style.height = area.scrollHeight + 'px'
  }, [draft])

  return (
    <div className="compose">
      {chat.error && (
        <p role="alert" className="error">
          {chat.error}
        </p>
      )}
      <div className="bar">
        <textarea
          rows={1}
          aria-label="Сообщение"
          ref={composer}
          value={draft}
          placeholder="Сообщение"
          maxLength={4000}
          readOnly={chat.sending}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void send()
            }
          }}
        />
        {draft.length >= 3900 && <small>{4000 - draft.length}</small>}
        <button
          className="send"
          aria-label="Отправить"
          disabled={!draft.trim() || chat.sending}
          onClick={() => {
            void send()
            composer.current?.focus()
          }}
        >
          {chat.sending ? <LoaderCircle className="spin" /> : <SendHorizontal />}
        </button>
      </div>
    </div>
  )
}
