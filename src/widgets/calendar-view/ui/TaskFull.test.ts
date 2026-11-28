import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  bottomSheet: vi.fn(),
  onOk: vi.fn(),
  getFile: vi.fn(),
  share: vi.fn(),
  canShareFiles: vi.fn(),
  notify: vi.fn(),
}))

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('quasar', async (importOriginal) => {
  const original = await importOriginal<typeof import('quasar')>()
  return {
    ...original,
    useQuasar: () => ({
      platform: { is: { desktop: true } },
      bottomSheet: mocks.bottomSheet,
      notify: mocks.notify,
    }),
  }
})
vi.mock('pinia', async () => {
  const { ref } = await import('vue')
  return { storeToRefs: () => ({ isLoggedIn: ref(false) }) }
})
vi.mock('@/entities/oidc-session', () => ({ default: () => ({}) }))
vi.mock('@/features/pod-sync', () => ({ usePodStore: () => ({}) }))
vi.mock('@/entities/contract', () => ({
  default: () => ({}),
  ContractCarouselComponent: { template: '<div />' },
}))
vi.mock('@/shared/model/lang', () => ({
  default: () => ({ language: 'ru-RU' }),
}))
vi.mock('@/shared/lib/geoService', () => ({ openMap: vi.fn() }))
vi.mock('@/shared/lib/databaseService', () => ({ keyPair: {} }))
vi.mock('@/shared/lib/markdownHelper', () => ({
  parse: (value: string) => value,
}))
vi.mock('@/shared/lib/dateHelper', () => ({ isDateNotOk: () => false }))
vi.mock('@/shared/lib/fileHelper', () => ({
  canShare: true,
  canShareFiles: mocks.canShareFiles,
  getFileFromUrl: mocks.getFile,
  filesShare: mocks.share,
}))
vi.mock('@/features/contract-calendar', () => ({}))
vi.mock('@/shared/lib/mailHelper', () => ({ mailUrl: vi.fn() }))
vi.mock('@/shared/lib/urlHelper', () => ({ open: vi.fn() }))
vi.mock('@/shared/lib/customLoaders', () => ({ documentLoader: vi.fn() }))

import TaskFull from './TaskFull.vue'

const wrappers: ReturnType<typeof shallowMount>[] = []
function render(props = {}) {
  const wrapper = shallowMount(TaskFull, {
    props: {
      eventId: '42',
      title: 'Встреча',
      startTime: new Date('2026-08-14T09:00:00.000Z'),
      ...props,
    },
    global: {
      stubs: {
        TaskDetails: {
          template:
            '<section><slot name="actions" /><slot name="tags" /></section>',
        },
        QBtn: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        QTooltip: { template: '<span><slot /></span>' },
        QIcon: true,
        QSeparator: true,
        QCardSection: { template: '<section><slot /></section>' },
        QCard: { template: '<section><slot /></section>' },
      },
    },
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeEach(() => {
  mocks.bottomSheet.mockReturnValue({ onOk: mocks.onOk })
  mocks.canShareFiles.mockReturnValue(true)
  mocks.share.mockResolvedValue(undefined)
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.clearAllMocks()
})

describe('TaskFull', () => {
  test('emits remove after clicking the delete button', async () => {
    const wrapper = render()

    await wrapper.get('button[aria-label="Удалить событие"]').trigger('click')

    expect(wrapper.emitted('remove')).toHaveLength(1)
  })

  test('does not share attachments from a previously selected task', async () => {
    mocks.getFile.mockResolvedValue(new File(['image'], 'photo.png'))
    const wrapper = render({
      attaches: [
        {
          '@type': 'Image',
          'mediaType': 'image/png',
          'url': 'https://example.com/photo.png',
        },
      ],
    })
    await wrapper.get('button[icon="share"]').trigger('click')
    const prepare = mocks.onOk.mock.calls[0][0] as (action: {
      id: string
    }) => Promise<void>
    await prepare({ id: 'share' })

    const share = mocks.onOk.mock.calls[1][0] as () => void
    await wrapper.setProps({ eventId: '43' })
    share()

    expect(mocks.share).not.toHaveBeenCalled()
  })

  test.each([false, true])(
    'prepares on request and requires a fresh share click (unsupported=%s)',
    async (unsupported) => {
      let finish!: (file: File) => void
      mocks.getFile.mockReturnValue(
        new Promise<File>((resolve) => {
          finish = resolve
        }),
      )
      mocks.canShareFiles.mockReturnValue(!unsupported)
      const file = new File(['image'], 'photo.png', { type: 'image/png' })
      const wrapper = render({
        attaches: [
          {
            '@type': 'Image',
            'mediaType': 'image/png',
            'url': 'https://example.com/photo.png',
          },
        ],
      })
      expect(mocks.getFile).not.toHaveBeenCalled()
      await wrapper.get('button[icon="share"]').trigger('click')
      expect(mocks.getFile).not.toHaveBeenCalled()
      const prepare = mocks.onOk.mock.calls[0][0] as (action: {
        id: string
      }) => Promise<void>
      const pending = prepare({ id: 'share' })
      expect(mocks.getFile).toHaveBeenCalledExactlyOnceWith(
        'https://example.com/photo.png',
      )
      expect(mocks.share).not.toHaveBeenCalled()
      finish(file)
      await pending
      expect(mocks.canShareFiles).toHaveBeenCalledWith([file])
      expect(mocks.share).not.toHaveBeenCalled()
      if (unsupported) {
        expect(mocks.bottomSheet).toHaveBeenCalledOnce()
        expect(mocks.notify).toHaveBeenCalledWith(
          expect.objectContaining({ type: 'info' }),
        )
      } else {
        expect(mocks.bottomSheet).toHaveBeenCalledTimes(2)
        const share = mocks.onOk.mock.calls[1][0] as () => void
        share()
        expect(mocks.share).toHaveBeenCalledExactlyOnceWith([file])
        await flushPromises()
        expect(mocks.notify).not.toHaveBeenCalled()
      }
    },
  )
})
