import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient, phoneNumber, parseIncoming } from '../src/api'
import { append } from '../src/chat'

test('нормализация номеров РФ и РБ', () => {
  for (const raw of ['+7 (900) 123-45-67', '89001234567', '79001234567'])
    assert.equal(phoneNumber(raw), '79001234567')
  assert.equal(phoneNumber('+375 29 123 45 67'), '375291234567')
  for (const invalid of ['+7', '700text00000000', '+493012345678', '37512345678'])
    assert.throws(() => phoneNumber(invalid))
})

test('адрес инстанса нельзя перенаправить на сторонний сайт', () => {
  for (const host of [
    'https://3100.api.green-api.com.example.org',
    'http://api.green-api.com',
    'https://api.green-api.com@other.org',
  ]) {
    assert.throws(() => createClient({ id: '3100000000', token: 'test', host }))
  }
})

const body = {
  typeWebhook: 'incomingMessageReceived',
  idMessage: '123456789012345678901',
  timestamp: 1763115112,
  senderData: { chatId: '123', chatType: 'user', senderName: 'Ира' },
  messageData: { typeMessage: 'textMessage', textMessageData: { textMessage: 'Привет' } },
}

test('обычный текст, ссылка и ответ с цитатой', () => {
  assert.deepEqual(parseIncoming(body), {
    chatId: '123',
    name: 'Ира',
    message: { id: body.idMessage, text: 'Привет', mine: false, at: 1763115112000 },
  })
  for (const typeMessage of ['extendedTextMessage', 'quotedMessage']) {
    assert.equal(
      parseIncoming({
        ...body,
        messageData: { typeMessage, extendedTextMessageData: { text: 'Ответ' } },
      })?.message.text,
      'Ответ',
    )
  }
})

test('служебные, исходящие, групповые и нетекстовые события не отображаются', () => {
  assert.equal(parseIncoming({ ...body, typeWebhook: 'outgoingAPIMessageReceived' }), undefined)
  assert.equal(parseIncoming({ ...body, senderData: { chatId: '-123' } }), undefined)
  assert.equal(parseIncoming({ ...body, messageData: { typeMessage: 'imageMessage' } }), undefined)
  assert.equal(parseIncoming(), undefined)
})

test('повторная доставка не меняет счётчик и историю', () => {
  const item = parseIncoming(body)!
  const chats = append([], item, null)
  assert.equal(chats[0].unread, 1)
  assert.equal(append(chats, item, null), chats)
  const next = append(chats, { ...item, chatId: '456' }, '456')
  assert.equal(next.length, 2)
  assert.equal(next[0].unread, 0)
})
