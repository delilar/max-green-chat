export type Credentials = { id: string; token: string; host?: string }
export const deliveryLabels = {
  accepted: 'Принято к отправке',
  delivered: 'Доставлено',
  read: 'Прочитано',
  failed: 'Не удалось отправить сообщение в MAX. Попробуйте позже.',
  noAccount: 'Не отправлено. У получателя нет аккаунта MAX.',
  suspended: 'Не отправлено. Для этого инстанса действует ограничение MAX.',
  notInGroup: 'Не отправлено. Нет доступа к чату.',
} as const
export type Delivery = keyof typeof deliveryLabels
export type StatusEvent = { chatId: string; id: string; status: Delivery }
export type Message = { id: string; text: string; mine: boolean; at: number; status?: Delivery }
export type Incoming = { chatId: string; name?: string; message: Message }

export class ApiError extends Error {}

export function explain(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'Нет связи с GREEN-API. Проверьте сеть и адрес инстанса.'
}

export function phoneNumber(value: string) {
  const clean = value
    .trim()
    .replace(/[\s()-]/g, '')
    .replace(/^8(?=\d{10}$)/, '7')
    .replace(/^\+/, '')
  if (!/^(7\d{10}|375\d{9})$/.test(clean))
    throw new ApiError('Введите номер в формате +7 900 123-45-67 или +375 29 123-45-67.')
  return clean
}

type Notification = {
  typeWebhook?: string
  status?: string
  chatId?: string
  idMessage?: string
  timestamp?: number
  senderData?: { chatId?: string; chatType?: string; senderName?: string; senderContactName?: string }
  messageData?: {
    typeMessage?: string
    textMessageData?: { textMessage?: string }
    extendedTextMessageData?: { text?: string }
  }
}

export function parseStatus(body?: Notification): StatusEvent | undefined {
  if (
    body?.typeWebhook !== 'outgoingMessageStatus' ||
    !body.idMessage ||
    !body.chatId ||
    !/^\d+$/.test(body.chatId) ||
    !body.status ||
    !Object.hasOwn(deliveryLabels, body.status) ||
    body.status === 'accepted'
  )
    return
  return { chatId: String(body.chatId), id: String(body.idMessage), status: body.status as Delivery }
}

type Settings = {
  typeInstance?: string
  webhookUrl: string
  incomingWebhook: string
  outgoingWebhook?: string
  outgoingMessageWebhook?: string
  outgoingAPIMessageWebhook?: string
}

export function checkSettings(settings: Settings) {
  if (!settings || typeof settings.webhookUrl !== 'string')
    throw new ApiError('Не удалось проверить настройки. Повторите подключение.')
  if (settings.typeInstance && settings.typeInstance !== 'v3')
    throw new ApiError('Выберите инстанс MAX в кабинете GREEN-API.')
  if (settings.webhookUrl.trim())
    throw new ApiError(
      'Для HTTP API нужен тестовый инстанс с пустым webhookUrl. Проверьте настройки в кабинете GREEN-API.',
    )
  if (settings.incomingWebhook !== 'yes')
    throw new ApiError(
      'Включите уведомления о входящих сообщениях (incomingWebhook) в кабинете GREEN-API и подключитесь снова.',
    )
  const missing = (
    ['outgoingWebhook', 'outgoingMessageWebhook', 'outgoingAPIMessageWebhook'] as const
  ).filter((field) => settings[field] !== 'yes')
  return missing.length
    ? `Статусы доставки могут быть недоступны. В кабинете GREEN-API включите ${missing.join(', ')}.`
    : ''
}

export function parseIncoming(body?: Notification): Incoming | undefined {
  const sender = body?.senderData
  const data = body?.messageData
  if (
    body?.typeWebhook !== 'incomingMessageReceived' ||
    !body.idMessage ||
    !sender?.chatId ||
    (sender.chatType && sender.chatType !== 'user') ||
    !/^\d+$/.test(sender.chatId)
  )
    return
  const text =
    data?.typeMessage === 'textMessage'
      ? data.textMessageData?.textMessage
      : ['extendedTextMessage', 'quotedMessage'].includes(data?.typeMessage ?? '')
        ? data?.extendedTextMessageData?.text
        : undefined
  if (!text || typeof text !== 'string') return
  return {
    chatId: String(sender.chatId),
    name: sender.senderContactName || sender.senderName,
    message: {
      id: String(body.idMessage),
      text,
      mine: false,
      at: body.timestamp ? body.timestamp * 1000 : Date.now(),
    },
  }
}

export function createClient({ id, token, host }: Credentials) {
  if (!/^\d{5,15}$/.test(id)) throw new ApiError('Проверьте idInstance. В нём должны быть только цифры.')
  if (!/^[\w.-]+$/.test(token) || token === '.' || token === '..')
    throw new ApiError('Проверьте apiTokenInstance.')
  const origin = host?.replace(/\/$/, '') || `https://${id.slice(0, 4)}.api.green-api.com`
  if (!/^https:\/\/(\d{4}\.)?api\.green-api\.com$/.test(origin)) {
    throw new ApiError(
      'Скопируйте apiUrl из кабинета GREEN-API, например https://3100.api.green-api.com.',
    )
  }
  const session = new AbortController()

  async function request<T>(
    method: string,
    payload?: object,
    suffix = '',
    signal = session.signal,
  ): Promise<T> {
    const response = await fetch(`${origin}/waInstance${id}/${method}/${token}${suffix}`, {
      method: payload ? 'POST' : method === 'deleteNotification' ? 'DELETE' : 'GET',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: JSON.stringify(payload),
      signal: AbortSignal.any([session.signal, signal, AbortSignal.timeout(30000)]),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    const raw = await response.text()
    if (!response.ok) {
      if (/webhook.?url/i.test(raw))
        throw new ApiError('Для получения ответов очистите webhookUrl в кабинете GREEN-API.')
      if (response.status === 429) throw new ApiError('Лимит запросов исчерпан. Попробуйте позже.')
      if ([401, 403].includes(response.status))
        throw new ApiError('Доступ запрещён. Проверьте данные и ограничения инстанса.')
      throw new ApiError(
        `GREEN-API отклонил запрос (HTTP ${response.status}). Проверьте данные инстанса.`,
      )
    }
    try {
      return JSON.parse(raw.trim() || 'null')
    } catch {
      throw new ApiError('Некорректный ответ GREEN-API.')
    }
  }

  return {
    close: () => session.abort(),
    async login() {
      const result = await request<{ stateInstance: string }>('getStateInstance')
      if (result?.stateInstance === 'suspended')
        throw new ApiError(
          'MAX временно ограничил отправку. Проверьте статус инстанса в кабинете GREEN-API.',
        )
      if (result?.stateInstance !== 'authorized')
        throw new ApiError('Инстанс не готов. Проверьте авторизацию MAX в кабинете GREEN-API.')
      return checkSettings(await request<Settings>('getSettings'))
    },
    async resolve(phone: string, signal: AbortSignal) {
      const account = await request<{ exist: boolean; chatId: string }>(
        'checkAccount',
        { phoneNumber: Number(phone) },
        '',
        signal,
      )
      if (!account?.exist || !/^\d+$/.test(account.chatId))
        throw new ApiError(
          'Не удалось найти аккаунт MAX. Проверьте номер и настройки приватности получателя.',
        )
      return String(account.chatId)
    },
    async send(chatId: string, message: string) {
      const result = await request<{ idMessage: string }>('sendMessage', { chatId, message })
      if (!result?.idMessage) throw new ApiError('GREEN-API не подтвердил отправку.')
      return String(result.idMessage)
    },
    async receive(signal: AbortSignal, onEvent: (item: Incoming | StatusEvent) => void) {
      const item = await request<{ receiptId: number; body: Notification } | null>(
        'receiveNotification',
        undefined,
        '?receiveTimeout=15',
        signal,
      )
      if (!item || signal.aborted) return
      if (!Number.isSafeInteger(item.receiptId)) throw new ApiError('Некорректный номер уведомления.')
      const event = parseStatus(item.body) ?? parseIncoming(item.body)
      if (event) onEvent(event)
      // Queue entries must be acknowledged even for unsupported message types.
      const ack = await request<{ result: boolean }>(
        'deleteNotification',
        undefined,
        `/${item.receiptId}`,
        signal,
      )
      if (!ack?.result) throw new ApiError('Не удалось подтвердить уведомление.')
    },
  }
}
export type Client = ReturnType<typeof createClient>
