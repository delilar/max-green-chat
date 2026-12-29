import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyStatus, finishSend, type Chat } from '../src/chat'
import { checkSettings, parseStatus, type StatusEvent } from '../src/api'

const pending: Chat = { id: '123', name: 'Аня', unread: 0, messages: [], sending: true }
const item = {
  chatId: '123',
  message: { id: '999999999999999999999', mine: true, text: 'Привет!', at: 1 },
}
const event: StatusEvent = { chatId: '123', id: item.message.id, status: 'read' }
const sent = finishSend([pending], item, '123')

test('статус сопоставляется с исходящим сообщением в нужном чате', () => {
  const notification = {
    typeWebhook: 'outgoingMessageStatus',
    chatId: '123',
    idMessage: item.message.id,
    status: 'read',
  }
  assert.deepEqual(parseStatus(notification), event)
  assert.equal(parseStatus({ ...notification, status: 'other' }), undefined)
  assert.equal(parseStatus({ ...notification, chatId: '-1' }), undefined)
  assert.equal(applyStatus(sent, { ...event, chatId: '234' })[0], sent[0])
  assert.equal(applyStatus(sent, { ...event, id: '111' })[0], sent[0])
  const incoming = { ...pending, sending: false, messages: [{ ...item.message, mine: false }] }
  assert.equal(applyStatus([incoming], event)[0], incoming)
})

test('прочитано не откатывается при повторной доставке', () => {
  const read = applyStatus(sent, event)
  assert.equal(applyStatus(read, { ...event, status: 'delivered' })[0].messages[0].status, 'read')
  assert.equal(applyStatus(read, event)[0], read[0])
})

test('статус, пришедший раньше ответа sendMessage, не теряется', () => {
  const early = applyStatus([pending], { ...event, status: 'failed' })
  const result = finishSend(early, item, '123')[0]
  assert.equal(result.messages[0].status, 'failed')
  assert.equal(result.sending, false)
  assert.equal(result.early, undefined)
})

test('инстанс другого мессенджера и некорректные настройки не допускаются', () => {
  assert.throws(
    () => checkSettings({ webhookUrl: '', incomingWebhook: 'yes', typeInstance: 'whatsapp' }),
    /MAX/,
  )
  assert.throws(() => checkSettings({ webhookUrl: ' ', incomingWebhook: 'no' }), /incomingWebhook/)
  assert.throws(
    () => checkSettings({ webhookUrl: 'https://example.org', incomingWebhook: 'yes' }),
    /webhookUrl/,
  )
})
