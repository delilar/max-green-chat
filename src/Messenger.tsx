import { useState } from 'react'
import { ArrowLeft, MessageCircle, X } from 'lucide-react'
import type { Client } from './api'
import { Avatar } from './Avatar'
import { NewChat } from './NewChat'
import { Sidebar, StartChat } from './Sidebar'
import { History } from './History'
import { Composer } from './Composer'
import { useChats } from './useChats'

type Props = { client: Client | null; notice: string; logout: () => void }

export function Messenger({ client, notice, logout }: Props) {
  const { chats, chat, selected, connection, draft, edit, select, send } = useChats(client)
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [showNotice, setShowNotice] = useState(Boolean(notice))
  const create = () => setCreating(true)

  function open(id: string, phone: string) {
    select(id, phone)
    setCreating(false)
    setQuery('')
  }

  return (
    <main className={`messenger ${chat ? 'opened' : ''}`}>
      {connection ? (
        <div role="alert" className="offline-bar">
          {connection} Повторяем подключение…
        </div>
      ) : (
        showNotice && (
          <div className="settings-note" role="status">
            {notice}
            <button className="icon" aria-label="Скрыть подсказку" onClick={() => setShowNotice(false)}>
              <X />
            </button>
          </div>
        )
      )}
      <div className="panes">
        <Sidebar
          chats={chats}
          selected={selected}
          query={query}
          setQuery={setQuery}
          connected={!connection}
          demo={!client}
          select={select}
          create={create}
          logout={logout}
        />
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

              <History key={chat.id} messages={chat.messages} />
              <Composer key={'composer-' + chat.id} chat={chat} draft={draft} edit={edit} send={send} />
            </>
          ) : (
            <div className="empty">
              <MessageCircle size={48} />
              <h2>Выберите чат</h2>
              <p>Или начните разговор по номеру телефона</p>
              <StartChat onClick={create} />
            </div>
          )}
        </section>
      </div>
      {creating && <NewChat client={client} open={open} cancel={() => setCreating(false)} />}
    </main>
  )
}
