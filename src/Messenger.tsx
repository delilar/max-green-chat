import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  Check,
  LogOut,
  MessageCircle,
  Phone,
  Search,
  SendHorizontal,
  SquarePen,
  X,
} from 'lucide-react'
import { explain, phoneNumber, type Client, type Incoming } from './api'
import { append, demoChats, type Chat } from './chat'

const time = (at: number) =>
  new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
const day = (at: number) =>
  new Date(at).toDateString() === new Date().toDateString()
    ? 'Сегодня'
    : new Date(at).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })

function Avatar({ chat }: { chat: Chat }) {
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

function NewChat({
  client,
  open,
  cancel,
}: {
  client: Client | null
  open: (id: string, phone: string) => void
  cancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [controller] = useState(() => new AbortController())
  useEffect(() => {
    ref.current?.showModal()
    return () => controller.abort()
  }, [controller])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError('')
    try {
      const phone = phoneNumber(String(new FormData(event.currentTarget).get('phone')))
      setPending(true)
      const id = client ? await client.resolve(phone, controller.signal) : phone
      if (!controller.signal.aborted) open(id, '+' + phone)
    } catch (err) {
      setError(explain(err))
      setPending(false)
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="modal-title" onCancel={cancel}>
      <form onSubmit={submit}>
        <div className="row">
          <h2 id="modal-title">Новый чат</h2>
          <button className="icon" type="button" aria-label="Закрыть" onClick={cancel}>
            <X />
          </button>
        </div>
        <label htmlFor="phone">Номер телефона</label>
        <div className="field">
          <Phone size={18} />
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+7 900 123-45-67"
            required
            autoFocus
            disabled={pending}
          />
        </div>
        <p className="hint">
          {client ? 'Номера России и Беларуси' : 'В деморежиме сообщения остаются в этой вкладке.'}
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={pending}>
          {pending ? 'Ищем в MAX…' : 'Создать чат'}
        </button>
      </form>
    </dialog>
  )
}

export function Messenger({ client, logout }: { client: Client | null; logout: () => void }) {
  const [chats, setChats] = useState<Chat[]>(() => (client ? [] : demoChats()))
  const [selected, setSelected] = useState<string | null>(client ? null : '1')
  const active = useRef(selected)
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [connection, setConnection] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sending, setSending] = useState<Record<string, boolean>>({})
  const messages = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const timers = useRef(new Set<number>())
  const chat = chats.find((c) => c.id === selected)
  const draft = chat ? (drafts[chat.id] ?? '') : ''
  const filtered = chats.filter((c) =>
    (c.name + (c.phone ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  )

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
          setChats((prev) => append(prev, item, current))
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

  useEffect(() => {
    const node = messages.current
    if (node) node.scrollTop = node.scrollHeight
  }, [selected, chat?.messages.length])

  useEffect(() => {
    const area = composer.current
    if (!area) return
    area.style.height = 'auto'
    area.style.height = area.scrollHeight + 'px'
  }, [draft, selected])

  function select(id: string | null, phone?: string) {
    active.current = id
    setSelected(id)
    setCreating(false)
    if (phone) setQuery('')
    setChats((prev) => {
      if (id && phone && !prev.some((c) => c.id === id)) {
        return [{ id, phone, name: phone, messages: [], unread: 0 }, ...prev]
      }
      return prev.map((c) => (c.id === id ? { ...c, phone: phone ?? c.phone, unread: 0 } : c))
    })
  }

  function add(item: Incoming) {
    const current = active.current
    setChats((prev) => append(prev, item, current))
  }

  async function send() {
    const text = draft.trim()
    if (!chat || !text || sending[chat.id] || text.length > 4000) return
    const chatId = chat.id
    setSending((prev) => ({ ...prev, [chatId]: true }))
    setErrors((prev) => ({ ...prev, [chatId]: '' }))
    try {
      const id = client ? await client.send(chatId, text) : crypto.randomUUID()
      add({ chatId, message: { id, text, mine: true, at: Date.now() } })
      setDrafts((prev) => ({ ...prev, [chatId]: '' }))
      if (!client) {
        const timer = window.setTimeout(() => {
          timers.current.delete(timer)
          add({
            chatId,
            message: {
              id: crypto.randomUUID(),
              text: 'Сообщение получено! Это автоматический ответ в демочате.',
              mine: false,
              at: Date.now(),
            },
          })
        }, 850)
        timers.current.add(timer)
      }
    } catch (err) {
      setErrors((prev) => ({ ...prev, [chatId]: explain(err) + ' Отправка не подтверждена.' }))
    } finally {
      setSending((prev) => ({ ...prev, [chatId]: false }))
    }
  }

  const newButton = (
    <button className="primary" onClick={() => setCreating(true)}>
      <SquarePen />
      Новый чат
    </button>
  )
  return (
    <main className={`messenger ${chat ? 'opened' : ''}`}>
      <aside>
        <header>
          <img src="./chat.svg" alt="" width="34" height="34" />
          <h1>Чаты</h1>
          <button
            title="Новый чат"
            aria-label="Новый чат"
            className="icon accent"
            onClick={() => setCreating(true)}
          >
            <SquarePen />
          </button>
        </header>
        <div className="search">
          <Search size={19} />
          <input
            type="search"
            aria-label="Поиск чатов"
            placeholder="Поиск"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <nav aria-label="Чаты">
          {filtered.map((c) => {
            const last = c.messages.at(-1)
            return (
              <button
                key={c.id}
                className="contact"
                aria-current={c.id === selected}
                onClick={() => select(c.id)}
              >
                <Avatar chat={c} />
                <span className="preview">
                  <span className="row">
                    <strong>{c.name}</strong>
                    {last && <time>{time(last.at)}</time>}
                  </span>
                  <span className="row">
                    <span className="snippet">
                      {last?.mine && 'Вы: '}
                      {last?.text ?? 'Нет сообщений'}
                    </span>
                    {c.unread > 0 && <span className="badge">{c.unread}</span>}
                  </span>
                </span>
              </button>
            )
          })}
          {!filtered.length && (
            <div className="no-results">
              {query ? 'Чаты не найдены' : <>У вас пока нет чатов{newButton}</>}
            </div>
          )}
        </nav>
        <footer>
          <span className={connection ? 'status offline' : 'status'}>
            {client ? (connection ? 'Нет связи' : 'GREEN-API') : 'Деморежим'}
          </span>
          <button className="exit" onClick={logout}>
            <LogOut size={17} />
            Выйти
          </button>
        </footer>
      </aside>
      {connection && (
        <div role="alert" className="offline-bar">
          {connection} Повторяем подключение…
        </div>
      )}
      <section className="conversation wallpaper" aria-label="Переписка">
        {chat ? (
          <>
            <header>
              <button className="icon back" aria-label="К чатам" onClick={() => select(null)}>
                <ArrowLeft />
              </button>
              <Avatar chat={chat} />
              <div className="person">
                <strong>{chat.name}</strong>
                <small>
                  {client ? (chat.phone && chat.phone !== chat.name ? chat.phone : 'MAX') : 'Демочат'}
                </small>
              </div>
            </header>
            <div className="history" role="log" ref={messages}>
              {!chat.messages.length && <span className="tag">Напишите первое сообщение</span>}
              {chat.messages.map((m, i) => (
                <div key={m.id} className="entry">
                  {(!i || day(m.at) !== day(chat.messages[i - 1].at)) && (
                    <span className="tag">{day(m.at)}</span>
                  )}
                  <div className={m.mine ? 'bubble mine' : 'bubble'}>
                    {m.text}
                    <time>
                      {time(m.at)}
                      {m.mine && <Check size={16} aria-label="Принято к отправке" />}
                    </time>
                  </div>
                </div>
              ))}
            </div>
            <div className="compose">
              {errors[chat.id] && (
                <p role="alert" className="error">
                  {errors[chat.id]}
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
                  readOnly={sending[chat.id]}
                  onChange={(e) => setDrafts({ ...drafts, [chat.id]: e.target.value })}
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
                  disabled={!draft.trim() || sending[chat.id]}
                  onClick={() => {
                    void send()
                    composer.current?.focus()
                  }}
                >
                  <SendHorizontal />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty">
            <MessageCircle size={48} />
            <h2>Выберите чат</h2>
            <p>Или начните разговор по номеру телефона</p>
            {newButton}
          </div>
        )}
      </section>
      {creating && <NewChat client={client} open={select} cancel={() => setCreating(false)} />}
    </main>
  )
}
