import { LogOut, Search, SquarePen } from 'lucide-react'
import { Avatar } from './Avatar'
import { isFailure, time, type Chat } from './chat'

export function StartChat({ onClick }: { onClick: () => void }) {
  return (
    <button className="primary" onClick={onClick}>
      <SquarePen />
      Новый чат
    </button>
  )
}

type SidebarProps = {
  chats: Chat[]
  selected: string | null
  query: string
  setQuery: (query: string) => void
  connected: boolean
  demo: boolean
  select: (id: string) => void
  create: () => void
  logout: () => void
}
export function Sidebar({
  chats,
  selected,
  query,
  setQuery,
  connected,
  demo,
  select,
  create,
  logout,
}: SidebarProps) {
  const filtered = chats.filter((c) =>
    (c.name + (c.phone ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <aside>
      <header>
        <img src="./chat.svg" alt="" width="34" height="34" />
        <h1>Чаты</h1>
        <button
          title="Новый чат"
          aria-label="Новый чат"
          className="icon accent"
          onClick={() => create()}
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
                  <span className={isFailure(last?.status) ? 'snippet failed' : 'snippet'}>
                    {isFailure(last?.status) ? 'Не отправлено · ' : last?.mine && 'Вы: '}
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
            {query ? (
              'Чаты не найдены'
            ) : (
              <>
                У вас пока нет чатов
                <StartChat onClick={create} />
              </>
            )}
          </div>
        )}
      </nav>
      <footer>
        <span className={connected ? 'status' : 'status offline'}>
          {demo ? 'Деморежим' : connected ? 'GREEN-API' : 'Нет связи'}
        </span>
        <button className="exit" onClick={logout}>
          <LogOut size={17} />
          Выйти
        </button>
      </footer>
    </aside>
  )
}
