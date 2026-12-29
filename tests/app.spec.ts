import { test, expect } from '@playwright/test'

for (const [width, height] of [
  [1280, 720],
  [390, 844],
]) {
  test(`демочат, поиск, ввод и выход на ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByLabel('idInstance')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: info.outputPath('login.png') })
    await page.getByText('Открыть демочат').click()
    await expect(page.getByText('Отличная идея! Во сколько?')).toBeVisible()
    await page.screenshot({ path: info.outputPath('chat.png') })
    const area = page.getByRole('textbox', { name: 'Сообщение' })
    await area.fill('Я на месте')
    await area.press('Shift+Enter')
    await area.press('Enter')
    await expect(page.getByRole('log').getByText(/автоматический ответ/)).toBeVisible()
    await area.fill('а'.repeat(1000))
    await area.press('Enter')
    await expect(page.getByRole('log')).toContainText('а'.repeat(1000))
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    if (width < 720) await page.getByLabel('К чатам').click()
    await page.getByLabel('Поиск чатов').fill('лиза')
    await expect(page.getByRole('navigation').getByRole('button')).toHaveCount(1)
    await page.getByLabel('Новый чат').click()
    await page.getByLabel('Номер телефона').fill('123')
    await page.getByText('Создать чат').click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByText('Выйти').click()
    await expect(page.getByLabel('idInstance')).toHaveValue('')
  })
}

test('MAX HTTP API: авторизация, поиск, сбой отправки, повтор, получение и подтверждение', async ({
  page,
}, info) => {
  let sent = false,
    delivered = false,
    fails = true
  const calls: string[] = []
  await page.route('https://*.green-api.com/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    expect(url.host).toBe('3100.api.green-api.com')
    const method = url.pathname.split('/')[2]
    calls.push(method)
    expect(url.pathname).toContain(`/waInstance3100000000/${method}/fakeToken`)
    switch (method) {
      case 'getStateInstance':
        await new Promise((resolve) => setTimeout(resolve, 350))
        return route.fulfill({ json: { stateInstance: 'authorized' } })
      case 'getSettings':
        return route.fulfill({
          json: {
            typeInstance: 'v3',
            webhookUrl: '',
            incomingWebhook: 'yes',
            outgoingWebhook: 'yes',
            outgoingMessageWebhook: 'yes',
            outgoingAPIMessageWebhook: 'yes',
          },
        })
      case 'checkAccount':
        expect(req.postDataJSON()).toEqual({ phoneNumber: 79001234567 })
        return route.fulfill({ json: { exist: true, chatId: '34567' } })
      case 'sendMessage':
        expect(req.method()).toBe('POST')
        expect(req.postDataJSON()).toEqual({ chatId: '34567', message: 'Вы на связи?' })
        if (fails) {
          fails = false
          return route.abort()
        }
        sent = true
        return route.fulfill({ json: { idMessage: '1' } })
      case 'receiveNotification':
        if (!sent || delivered) return route.fulfill({ body: 'null' })
        return route.fulfill({
          json: {
            receiptId: 17,
            body: {
              typeWebhook: 'incomingMessageReceived',
              senderData: { chatId: '34567', senderName: 'Андрей' },
              idMessage: '2',
              messageData: {
                typeMessage: 'textMessage',
                textMessageData: { textMessage: 'Да, всё работает!' },
              },
            },
          },
        })
      case 'deleteNotification':
        expect(req.method()).toBe('DELETE')
        expect(url.pathname.endsWith('/17')).toBeTruthy()
        if (calls.filter((s) => s === method).length === 1)
          return route.fulfill({ status: 503, body: '' })
        delivered = true
        return route.fulfill({ json: { result: true } })
      default:
        throw Error('Лишний вызов API')
    }
  })
  await page.goto('/')
  await page.getByLabel('idInstance').fill('3100000000')
  await page.getByLabel('apiTokenInstance').fill('fakeToken')
  await page.getByRole('button', { name: 'Подключиться' }).click()
  await expect(page.getByText('Подключаемся…')).toBeDisabled()
  await expect(page.getByText('Выберите чат')).toBeVisible()
  await page.screenshot({ path: info.outputPath('empty.png') })
  await page.getByLabel('Новый чат').click()
  await page.getByLabel('Номер телефона').fill('+7 (900) 123-45-67')
  await page.getByText('Создать чат').click()
  const editor = page.getByLabel('Сообщение', { exact: true })
  await editor.fill('Вы на связи?')
  await editor.press('Enter')
  await expect(page.getByRole('alert')).toContainText('не подтверждена')
  await expect(editor).toHaveValue('Вы на связи?')
  await page.getByLabel('Отправить').click()
  await expect(page.getByRole('alert')).toContainText('503')
  await expect.poll(() => delivered).toBeTruthy()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('log').getByText(/Да, всё работает/)).toHaveCount(1)
  await expect(editor).toHaveValue('')
  await page.getByText('Выйти').click()
  await expect(page.getByLabel('apiTokenInstance')).toHaveValue('')
})

test('неверный токен не открывает чаты', async ({ page }) => {
  await page.route('https://*.green-api.com/**', (route) =>
    route.fulfill({ status: 403, body: 'forbidden' }),
  )
  await page.goto('/')
  await page.getByLabel('idInstance').fill('3100000000')
  await page.getByLabel('apiTokenInstance').fill('fakeToken')
  await page.getByRole('button', { name: 'Подключиться' }).click()
  await expect(page.getByRole('alert')).toContainText('Доступ запрещён')
  await expect(page.getByRole('button', { name: 'Подключиться' })).toBeEnabled()
})
