import { afterEach, expect, it, vi } from 'vitest'
import { requestWebPushPermission } from './webPushService'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('requests permission and subscribes through Web with an empty 201 response', async () => {
  vi.stubEnv('server', 'https://web.example')
  vi.stubGlobal('PushManager', class {})
  const notifications = {
    permission: 'default',
    requestPermission: vi.fn(() => {
      notifications.permission = 'granted'
      return Promise.resolve('granted')
    }),
  }
  vi.stubGlobal('Notification', notifications)
  const subscription = { endpoint: 'https://push.example/device' }
  const subscribe = vi.fn(() => Promise.resolve({ toJSON: () => subscription }))
  vi.stubGlobal('navigator', {
    userAgent: 'browser',
    serviceWorker: {
      ready: Promise.resolve({
        pushManager: {
          getSubscription: () => Promise.resolve(null),
          subscribe,
        },
      }),
    },
  })
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ publicKey: 'AQID' }))
    .mockResolvedValueOnce(new Response(null, { status: 201 }))
  vi.stubGlobal('fetch', fetcher)
  await requestWebPushPermission()
  expect(notifications.requestPermission).toHaveBeenCalledOnce()
  expect(fetcher).toHaveBeenNthCalledWith(1, 'https://web.example/web/push')
  expect(subscribe).toHaveBeenCalledWith({
    userVisibleOnly: true,
    applicationServerKey: new Uint8Array([1, 2, 3]),
  })
  expect(fetcher).toHaveBeenNthCalledWith(
    2,
    'https://web.example/web/push/subscribe',
    expect.objectContaining({
      credentials: 'include',
      method: 'POST',
      body: JSON.stringify({ ...subscription, userAgent: 'browser' }),
    }),
  )
})
