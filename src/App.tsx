import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, Hash } from 'lucide-react'
import { createClient, explain, type Client } from './api'
import { Messenger } from './Messenger'

export default function App() {
  const [session, setSession] = useState<{ client: Client | null; notice: string } | null>(null)
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const field = (key: string) => String(form.get(key) ?? '').trim()
    setPending(true)
    setError('')
    try {
      const client = createClient({ id: field('id'), token: field('token'), host: field('host') })
      const notice = await client.login()
      setSession({ client, notice })
      setVisible(false)
    } catch (err) {
      setError(explain(err))
    } finally {
      setPending(false)
    }
  }

  if (session)
    return (
      <Messenger
        client={session.client}
        notice={session.notice}
        logout={() => {
          session.client?.close()
          setSession(null)
          setError('')
          setVisible(false)
        }}
      />
    )

  return (
    <main className="login wallpaper">
      <section className="card">
        <img className="brand" width="70" height="70" src="./chat.svg" alt="" />
        <h1>Чат MAX</h1>
        <p className="sub">
          Введите данные из{' '}
          <a href="https://console.green-api.com/" target="_blank" rel="noreferrer">
            кабинета GREEN-API
          </a>
        </p>
        <form onSubmit={connect} autoComplete="off">
          <fieldset disabled={pending}>
            <label htmlFor="instance">idInstance</label>
            <div className="field">
              <Hash size={20} />
              <input
                id="instance"
                name="id"
                inputMode="numeric"
                placeholder="Например, 3100000000"
                required
              />
            </div>
            <label htmlFor="token">apiTokenInstance</label>
            <div className="field">
              <KeyRound size={19} />
              <input
                id="token"
                name="token"
                type={visible ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                required
                placeholder="Введите токен"
              />
              <button
                type="button"
                className="icon"
                aria-label={visible ? 'Скрыть токен' : 'Показать токен'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <details>
              <summary>Настроить apiUrl</summary>
              <div className="field">
                <input
                  name="host"
                  aria-label="apiUrl"
                  placeholder="https://3100.api.green-api.com"
                  spellCheck={false}
                />
              </div>
            </details>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary">
              {pending ? (
                <>
                  <LoaderCircle className="spin" />
                  Подключаемся…
                </>
              ) : (
                <>
                  Подключиться
                  <ArrowRight />
                </>
              )}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setSession({ client: null, notice: '' })}
            >
              Открыть демочат
            </button>
          </fieldset>
        </form>
        <p className="note">
          <LockKeyhole size={15} />
          Токен хранится только в памяти вкладки
        </p>
      </section>
      <p className="notice">
        Используйте тестовый инстанс. Чат удаляет из очереди
        <br className="wide" /> все обработанные уведомления, включая нетекстовые.
      </p>
    </main>
  )
}
