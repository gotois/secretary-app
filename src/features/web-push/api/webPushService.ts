async function getVapidPublicKey(): Promise<string> {
  const response = await fetch(import.meta.env.server + '/web/push')
  if (!response.ok) throw new Error('Unable to load the Web Push key')
  const { publicKey } = (await response.json()) as { publicKey: string }
  return publicKey
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replaceAll('-', '+')
    .replaceAll('_', '/')
  const rawData = window.atob(base64)
  return new Uint8Array([...rawData].map((char) => char.charCodeAt(0)))
}

async function getOrCreateSubscription(): Promise<PushSubscription> {
  const registration: ServiceWorkerRegistration =
    await navigator.serviceWorker.ready

  const existing = await registration.pushManager.getSubscription()
  if (existing) {
    return existing
  }

  const publicKey = await getVapidPublicKey()
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  })
}

async function sendSubscriptionToServer(
  subscription: PushSubscription,
): Promise<boolean> {
  const response = await fetch(import.meta.env.server + '/web/push/subscribe', {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({
      ...subscription.toJSON(),
      userAgent: navigator.userAgent,
    }),
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    },
  })
  if (response.status === 410) return false
  if (!response.ok) throw new Error('Unable to send subscription')
  return true
}

export async function requestWebPushPermission(): Promise<void> {
  if (
    !('PushManager' in window) ||
    !('Notification' in window) ||
    !navigator.serviceWorker
  ) {
    throw new Error('WebPush: not supported in this context')
  }

  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission
  if (permission !== 'granted') {
    throw new Error('WebPush: permission denied')
  }

  await silentResubscribe()
}

export async function silentResubscribe(): Promise<void> {
  if (!navigator.serviceWorker || Notification.permission !== 'granted') {
    throw new Error('WebPush: not supported in this context')
  }
  const subscription = await getOrCreateSubscription()
  if (await sendSubscriptionToServer(subscription)) return
  await subscription.unsubscribe()
  const renewed = await getOrCreateSubscription()
  if (!(await sendSubscriptionToServer(renewed))) {
    throw new Error('Web Push subscription expired')
  }
}
