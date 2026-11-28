import { ref } from 'vue'
import { Notify } from 'quasar'
import { requestWebPushPermission } from '../api/webPushService'

export function useWebPush() {
  const isLoading = ref(false)

  const permission = ref<NotificationPermission>(
    'Notification' in window ? Notification.permission : 'denied',
  )

  async function enable(): Promise<void> {
    isLoading.value = true
    try {
      await requestWebPushPermission()
    } catch (error) {
      Notify.create({
        message: 'Нет доступа к WebPush',
        type: 'warning',
      })
      console.warn(error)
    } finally {
      permission.value =
        'Notification' in window ? Notification.permission : 'denied'
      isLoading.value = false
    }
  }

  return {
    permission,
    isLoading,
    enable,
  }
}
