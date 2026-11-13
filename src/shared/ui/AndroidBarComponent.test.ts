import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('quasar', async (original) => ({
  ...(await original<typeof import('quasar')>()),
  useQuasar: () => ({ dark: { isActive: false } }),
}))
import AndroidBarComponent from './AndroidBarComponent.vue'

function render() {
  return mount(AndroidBarComponent, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        QBar: { template: '<div><slot /></div>' },
        QIcon: true,
        QSpace: true,
      },
    },
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'connection')
  Reflect.deleteProperty(navigator, 'getBattery')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Android status bar subscriptions', () => {
  test('removes network and battery listeners across repeated mounts', async () => {
    const connection = Object.assign(new EventTarget(), { effectiveType: '4g' })
    const battery = Object.assign(new EventTarget(), {
      charging: true,
      level: 0.5,
    })
    Object.defineProperties(navigator, {
      connection: { configurable: true, value: connection },
      getBattery: { configurable: true, value: async () => battery },
    })
    for (let index = 0; index < 2; index++) {
      const wrapper = render()
      await flushPromises()
      vi.mocked(console.warn).mockClear()
      connection.dispatchEvent(new Event('change'))
      battery.dispatchEvent(new Event('levelchange'))
      battery.dispatchEvent(new Event('chargingchange'))
      expect(console.warn).toHaveBeenCalledTimes(3)
      wrapper.unmount()
      vi.mocked(console.warn).mockClear()
      connection.dispatchEvent(new Event('change'))
      battery.dispatchEvent(new Event('levelchange'))
      battery.dispatchEvent(new Event('chargingchange'))
      expect(console.warn).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    }
  })

  test('does not subscribe when getBattery resolves after unmount', async () => {
    const battery = Object.assign(new EventTarget(), {
      charging: true,
      level: 1,
    })
    const add = vi.spyOn(battery, 'addEventListener')
    let finish!: (value: typeof battery) => void
    Object.defineProperty(navigator, 'getBattery', {
      configurable: true,
      value: () =>
        new Promise<typeof battery>((resolve) => {
          finish = resolve
        }),
    })
    const wrapper = render()
    wrapper.unmount()
    finish(battery)
    await flushPromises()
    expect(add).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
