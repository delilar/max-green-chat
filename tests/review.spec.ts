import { test, expect, type Page } from '@playwright/test'

const settings = {
  typeInstance: 'v3',
  webhookUrl: '',
  incomingWebhook: 'yes',
  outgoingWebhook: 'yes',
  outgoingMessageWebhook: 'yes',
  outgoingAPIMessageWebhook: 'yes',
}
type Scenario = {
  settings?: Partial<typeof settings>
  offline?: boolean
  queue?: object[]
  delaySend?: boolean
}

async function setup(page: Page, scenario: Scenario = {}) {
  const calls: string[] = []
  const queue = scenario.queue ?? []
  let sent = false
  let receipt = 1
  await page.route('https://*.green-api.com/**', async (route) => {
    const action = new URL(route.request().url()).pathname.split('/')[2]
    calls.push(action)
    switch (action) {
      case 'getStateInstance':
        return route.fulfill({ json: { stateInstance: 'authorized' } })
      case 'getSettings':
        expect(route.request().method()).toBe('GET')
        return route.fulfill({ json: { ...settings, ...scenario.settings } })
      case 'checkAccount':
        return route.fulfill({ json: { exist: true, chatId: '1234' } })
      case 'sendMessage':
        sent = true
        if (scenario.delaySend) await expect.poll(() => calls.includes('deleteNotification')).toBe(true)
        return route.fulfill({ json: { idMessage: '777' } })
      case 'receiveNotification':
        if (scenario.offline) return route.fulfill({ status: 400, body: 'custom webhook url is set' })
        if (!sent || !queue.length) return route.fulfill({ body: 'null' })
        return route.fulfill({ json: { receiptId: receipt, body: queue[0] } })
      case 'deleteNotification':
        expect(route.request().url()).toMatch(new RegExp('/' + receipt + '$'))
        receipt++
        queue.shift()
        return route.fulfill({ json: { result: true } })
      default:
        throw Error('Лишний вызов API: ' + action)
    }
  })
  await page.goto('/')
  await page.getByLabel('idInstance').fill('3100000000')
  await page.getByLabel('apiTokenInstance').fill('fakeToken')
  await page.getByRole('button', { name: 'Подключиться' }).click()
  return calls
}

async function send(page: Page, text = 'Тест статуса') {
  await page.getByLabel('Новый чат').click()
  await page.getByLabel('Номер телефона').fill('+7 900 123-45-67')
  await page.getByText('Создать чат').click()
  const editor = page.getByLabel('Сообщение', { exact: true })
  await editor.fill(text)
  await editor.press('Enter')
}

const statusEvent = (status: string) => ({
  typeWebhook: 'outgoingMessageStatus',
  chatId: '1234',
  idMessage: '777',
  status,
})

for (const [status, label] of [
  ['failed', 'Не удалось отправить'],
  ['noAccount', 'нет аккаунта MAX'],
  ['suspended', 'ограничение MAX'],
]) {
  test('отказ после отправки: ' + status, async ({ page }, info) => {
    const calls = await setup(page, { queue: [statusEvent(status)] })
    await send(page)
    await expect(page.getByRole('alert')).toContainText(label)
    await expect(page.getByLabel('Принято к отправке')).toHaveCount(0)
    await expect(page.getByRole('navigation')).toContainText('Не отправлено')
    await expect.poll(() => calls.includes('deleteNotification')).toBe(true)
    expect(calls.filter((s) => s === 'sendMessage')).toHaveLength(1)
    if (status === 'failed') await page.screenshot({ path: info.outputPath('failure.png') })
  })
}

test('прочитано до ответа sendMessage, повторное событие delivered', async ({ page }) => {
  const queue = [statusEvent('read'), statusEvent('delivered')]
  await setup(page, { queue, delaySend: true })
  await send(page)
  await expect.poll(() => queue.length).toBe(0)
  await expect(page.getByLabel('Прочитано')).toBeVisible()
  await expect(page.getByLabel('Доставлено')).toHaveCount(0)
})

test('при смене чата ответ и статус остаются в своём диалоге', async ({ page }) => {
  const queue: object[] = []
  await setup(page, { queue })
  await send(page)
  await expect(page.getByLabel('Принято к отправке')).toBeVisible()
  queue.push({
    typeWebhook: 'incomingMessageReceived',
    senderData: { chatId: '5555', senderName: 'Мария' },
    idMessage: '888',
    messageData: {
      typeMessage: 'textMessage',
      textMessageData: { textMessage: 'Ответ из другого чата' },
    },
  })
  const other = page.getByRole('navigation').getByRole('button', { name: /Мария/ })
  await expect(other).toBeVisible()
  await expect(page.getByRole('log')).not.toContainText('Ответ из другого чата')
  await other.click()
  const editor = page.getByLabel('Сообщение', { exact: true })
  await editor.fill('Черновик для Марии')
  queue.push(statusEvent('failed'))
  const first = page.getByRole('navigation').getByRole('button', { name: /Не отправлено/ })
  await expect(first).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await first.click()
  await expect(page.getByRole('alert')).toContainText('Не удалось отправить')
  await expect(editor).toHaveValue('')
  await other.click()
  await expect(editor).toHaveValue('Черновик для Марии')
})

test('переход от принятия к доставке и прочтению', async ({ page }) => {
  const queue: object[] = []
  await setup(page, { queue })
  await send(page)
  await expect(page.getByLabel('Принято к отправке')).toBeVisible()
  queue.push(statusEvent('delivered'))
  await expect(page.getByLabel('Доставлено')).toBeVisible()
  await expect.poll(() => queue.length).toBe(0)
  queue.push(statusEvent('read'))
  await expect(page.getByLabel('Прочитано')).toBeVisible()
})

test('ошибка очереди не перекрывает поиск на телефоне', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, { offline: true })
  const alert = page.getByRole('alert')
  const search = page.getByLabel('Поиск чатов')
  await expect(alert).toBeVisible()
  const rect = (await alert.boundingBox())!
  expect(rect.y + rect.height).toBeLessThan((await search.boundingBox())!.y)
  await search.click()
  await expect(search).toBeFocused()
  await page.screenshot({ path: info.outputPath('search.png') })
})

for (const [field, value] of [
  ['webhookUrl', 'https://example.org'],
  ['incomingWebhook', 'no'],
]) {
  test('проверка до чтения очереди: ' + field, async ({ page }) => {
    const calls = await setup(page, { settings: { [field]: value } })
    await expect(page.getByRole('alert')).toContainText(field)
    expect(calls).toEqual(['getStateInstance', 'getSettings'])
    await expect(page.getByRole('button', { name: 'Подключиться' })).toBeEnabled()
  })
}

test('неполные настройки статусов не блокируют чат', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await setup(page, { settings: { outgoingWebhook: 'no', outgoingAPIMessageWebhook: 'no' } })
  await expect(page.getByRole('status')).toContainText('outgoingWebhook')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320)
  await page.getByLabel('Скрыть подсказку').click()
  await send(page)
  await expect(page.getByLabel('Принято к отправке')).toBeVisible()
})

test('входящий текст не сбивает чтение истории', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 })
  const queue: object[] = []
  await setup(page, { queue })
  await send(page, 'строка переписки\n'.repeat(85))
  const log = page.getByRole('log')
  await expect(log.getByLabel('Принято к отправке')).toBeVisible()
  await expect.poll(() => log.evaluate((n) => n.scrollTop)).toBeGreaterThan(300)
  await log.press('Control+Home')
  await expect.poll(() => log.evaluate((n) => n.scrollTop)).toBe(0)
  queue.push({
    typeWebhook: 'incomingMessageReceived',
    senderData: { chatId: '1234' },
    idMessage: '888',
    messageData: { typeMessage: 'textMessage', textMessageData: { textMessage: 'Новый ответ' } },
  })
  const jump = page.getByText('К новым сообщениям')
  await expect(jump).toBeVisible()
  expect(await log.evaluate((n) => n.scrollTop)).toBe(0)
  await jump.click()
  await expect(log.getByText(/Новый ответ/)).toBeInViewport()
  await expect(jump).toHaveCount(0)
})
