import { mount, shallowMount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'

const { show } = vi.hoisted(() => ({ show: vi.fn() }))
const eventStoreMock = vi.hoisted(() => ({ deleteEvent: vi.fn() }))
const notify = vi.hoisted(() => vi.fn())
vi.mock('quasar', async (original) => ({
  ...(await original<typeof import('quasar')>()),
  useQuasar: () => ({
    dark: { isActive: false },
    notify,
    platform: { is: { desktop: false } },
  }),
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/features/event-editor', () => ({
  useEventStore: () => eventStoreMock,
}))
vi.mock('./TaskFull.vue', () => ({
  default: {
    emits: ['remove'],
    template: '<button @click="$emit(\'remove\')">Удалить</button>',
  },
}))
import CalendarEventCard from './CalendarEventCard.vue'

afterEach(() => {
  document.body.replaceChildren()
  vi.clearAllMocks()
})

describe('calendar event keyboard activation', () => {
  test('resolves the calendar UID before deleting the event', async () => {
    const wrapper = shallowMount(CalendarEventCard, {
      props: {
        eventId: '4ab25c3d-00cf-4c0a-8c72-4b59f2dd2007',
        title: 'Встреча',
        start: Temporal.ZonedDateTime.from(
          '2026-08-14T09:00:00+03:00[Europe/Moscow]',
        ),
        end: Temporal.ZonedDateTime.from(
          '2026-08-14T10:00:00+03:00[Europe/Moscow]',
        ),
      },
      global: {
        stubs: {
          QCard: { template: '<section><slot /></section>' },
          QCardSection: { template: '<section><slot /></section>' },
          QPopupProxy: { template: '<section><slot /></section>' },
          TaskFull: {
            emits: ['remove'],
            template: '<button @click="$emit(\'remove\')">Удалить</button>',
          },
        },
        directives: { ripple: () => {} },
      },
    })
    await wrapper.get('button').trigger('click')
    await notify.mock.calls[0]?.[0].actions[0].handler()
    expect(eventStoreMock.deleteEvent).toHaveBeenCalledWith({
      uid_tasks: ['4ab25c3d-00cf-4c0a-8c72-4b59f2dd2007'],
    })
    wrapper.unmount()
  })

  test.each([false, true])(
    'uses the Schedule-X focus stop (readOnly=%s)',
    (readOnly) => {
      const event = document.createElement('div')
      event.dataset.eventId = 'meeting'
      event.tabIndex = 0
      event.setAttribute('role', 'button')
      document.body.append(event)
      const calendarHandler = vi.fn()
      event.addEventListener('keydown', calendarHandler)
      const wrapper = mount(CalendarEventCard, {
        attachTo: event,
        props: {
          readOnly,
          eventId: 'meeting',
          title: 'Meeting',
          start: { epochMilliseconds: 0 } as Temporal.ZonedDateTime,
          end: { epochMilliseconds: 3600000 } as Temporal.ZonedDateTime,
          timezone: 'UTC',
        },
        global: {
          stubs: {
            QCard: { template: '<div><slot /></div>' },
            QCardSection: { template: '<div><slot /></div>' },
            QPopupProxy: { template: '<div />', methods: { show } },
          },
          directives: { ripple: () => {} },
        },
      })
      expect(event.querySelectorAll('[tabindex="0"]')).toHaveLength(0)
      event.focus()
      const enter = new KeyboardEvent('keydown', {
        key: 'Enter',
        cancelable: true,
      })
      event.dispatchEvent(enter)
      expect(enter.defaultPrevented).toBe(true)
      expect(show).toHaveBeenCalledExactlyOnceWith(enter)
      event.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', repeat: true }),
      )
      expect(show).toHaveBeenCalledOnce()

      show.mockClear()
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
      event.dispatchEvent(space)
      expect(space.defaultPrevented).toBe(true)
      expect(show).not.toHaveBeenCalled()
      event.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
      expect(show).toHaveBeenCalledOnce()
      expect(calendarHandler).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(event)

      wrapper.unmount()
      event.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      expect(calendarHandler).toHaveBeenCalledOnce()
      expect(show).toHaveBeenCalledOnce()
    },
  )
})
