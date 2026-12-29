import { useState, useRef, useEffect, type FormEvent } from 'react'
import { Phone, X } from 'lucide-react'
import { explain, phoneNumber, type Client } from './api'

export function NewChat({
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
