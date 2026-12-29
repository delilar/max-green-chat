import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, Check, CheckCheck, CircleAlert } from 'lucide-react'
import { deliveryLabels, type Delivery, type Message } from './api'
import { isFailure, time } from './chat'

const day = (at: number) =>
  new Date(at).toDateString() === new Date().toDateString()
    ? 'Сегодня'
    : new Date(at).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })

function Receipt({ status = 'accepted' }: { status?: Delivery }) {
  const label = deliveryLabels[status]
  const Icon = isFailure(status) ? CircleAlert : status === 'accepted' ? Check : CheckCheck
  return (
    <span role="img" aria-label={label} title={label} className={`receipt ${status}`}>
      <Icon size={16} />
    </span>
  )
}

export function History({ messages }: { messages: Message[] }) {
  const list = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const [unseen, setUnseen] = useState(false)
  const last = messages.at(-1)

  function scrollDown() {
    const node = list.current
    if (node) node.scrollTop = node.scrollHeight
    follow.current = true
    setUnseen(false)
  }

  useLayoutEffect(() => {
    if (follow.current || last?.mine) scrollDown()
    else setUnseen(true)
  }, [last?.id, last?.mine])

  useLayoutEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [messages])

  useLayoutEffect(() => {
    const node = list.current!
    const observer = new ResizeObserver(() => {
      if (follow.current) node.scrollTop = node.scrollHeight
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div
        className="history"
        role="log"
        tabIndex={0}
        aria-label="История сообщений"
        ref={list}
        onScroll={(e) => {
          const node = e.currentTarget
          follow.current = node.scrollHeight - node.clientHeight - node.scrollTop < 40
          if (follow.current) setUnseen(false)
        }}
      >
        {!messages.length && <span className="tag">Напишите первое сообщение</span>}
        {messages.map((m, i) => (
          <div key={m.id} className="entry">
            {(!i || day(m.at) !== day(messages[i - 1].at)) && <span className="tag">{day(m.at)}</span>}
            <div className={m.mine ? 'bubble mine' : 'bubble'}>
              {m.text}
              <time>
                {time(m.at)}
                {m.mine && <Receipt status={m.status} />}
              </time>
            </div>
            {m.status && isFailure(m.status) && (
              <div className="failure" role="alert">
                {deliveryLabels[m.status]}
              </div>
            )}
          </div>
        ))}
      </div>
      {unseen && (
        <button className="jump" onClick={scrollDown}>
          <ArrowDown />К новым сообщениям
        </button>
      )}
    </>
  )
}
