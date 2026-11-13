import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  convert: vi.fn(),
  getFile: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('quasar', async (original) => ({
  ...(await original<typeof import('quasar')>()),
  useQuasar: () => ({
    platform: { is: { safari: true } },
    notify: mocks.notify,
  }),
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/shared/lib/fileHelper', async (original) => ({
  ...(await original<typeof import('@/shared/lib/fileHelper')>()),
  convertBlobToPng: mocks.convert,
  getFileFromUrl: mocks.getFile,
}))
import ImageContextMenu from './ImageContextMenu.vue'

const wrappers: ReturnType<typeof mount>[] = []
function render() {
  const wrapper = mount(ImageContextMenu, {
    props: {
      image: { url: 'https://example.com/photo.jpg', mediaType: 'image/jpeg' },
    },
    global: {
      stubs: {
        QMenu: { template: '<div><slot /></div>' },
        QList: { template: '<div><slot /></div>' },
        QItem: { template: '<button><slot /></button>' },
        QItemSection: { template: '<span><slot /></span>' },
        QSeparator: true,
      },
      directives: { 'close-popup': () => {} },
    },
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeEach(() => {
  mocks.getFile.mockResolvedValue(new File(['image'], 'photo.jpg'))
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  Reflect.deleteProperty(navigator, 'clipboard')
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'canShare')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('image clipboard action', () => {
  test('invalidates prepared files when the image changes and ignores late downloads', async () => {
    let finish!: (file: File) => void
    const lateFile = new File(['later'], 'later.png')
    const wrapper = render()
    await flushPromises()
    mocks.getFile.mockReturnValue(
      new Promise<File>((resolve) => {
        finish = resolve
      }),
    )
    await wrapper.setProps({
      image: { url: 'https://example.com/later.png', mediaType: 'image/png' },
    })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo')
    expect(wrapper.text()).not.toContain('components.imageContextMenu.share')
    wrapper.unmount()
    finish(lateFile)
    await flushPromises()
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
  })

  test('offers sharing only after preparation and capability validation', async () => {
    let finish!: (file: File) => void
    mocks.getFile.mockReturnValue(
      new Promise<File>((resolve) => {
        finish = resolve
      }),
    )
    const share = vi
      .fn()
      .mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    const canShare = vi.fn(() => true)
    Object.defineProperties(navigator, {
      share: { configurable: true, value: share },
      canShare: { configurable: true, value: canShare },
    })
    const wrapper = render()
    expect(wrapper.text()).not.toContain('components.imageContextMenu.share')
    const file = new File(['image'], 'photo.png', { type: 'image/png' })
    finish(file)
    await flushPromises()
    expect(canShare).toHaveBeenCalledWith({ files: [file] })
    const action = wrapper
      .findAll('button')
      .find((button) => button.text().endsWith('.share'))!
    action.element.click()
    expect(share).toHaveBeenCalledWith({ title: 'photo.png', files: [file] })
    await flushPromises()
    expect(mocks.notify).not.toHaveBeenCalled()
  })

  test.each(['clipboard', 'ClipboardItem'])(
    'keeps the menu usable without %s',
    async (missing) => {
      if (missing !== 'clipboard')
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { write: vi.fn() },
        })
      vi.stubGlobal(
        'ClipboardItem',
        missing === 'ClipboardItem' ? undefined : class {},
      )
      const wrapper = render()
      await flushPromises()
      expect(wrapper.text()).toContain('components.imageContextMenu.open')
      expect(wrapper.text()).not.toContain('components.imageContextMenu.copy')
    },
  )

  test.each(['success', 'conversion', 'permission'])(
    'writes before PNG preparation finishes in Safari (outcome=%s)',
    async (outcome) => {
      const png = new Blob(['png'], { type: 'image/png' })
      let finish!: (blob: Blob) => void
      let reject!: (error: Error) => void
      mocks.convert.mockReturnValue(
        new Promise<Blob>((resolve, fail) => {
          finish = resolve
          reject = fail
        }),
      )
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: true, blob: async () => png }),
      )
      class Item {
        constructor(public data: Record<string, Promise<Blob>>) {}
      }
      vi.stubGlobal('ClipboardItem', Item)
      const write = vi.fn(async ([item]: Item[]) => {
        if (outcome === 'permission')
          throw new DOMException('Denied', 'NotAllowedError')
        await item.data['image/png']
      })
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write },
      })
      const wrapper = render()
      await flushPromises()
      const copy = wrapper
        .findAll('button')
        .find((button) => button.text().endsWith('.copy'))!
      copy.element.click()
      expect(write).toHaveBeenCalledOnce()
      expect(mocks.convert).not.toHaveBeenCalled()
      await flushPromises()
      if (outcome === 'conversion') reject(new Error('Invalid image'))
      else finish(png)
      await flushPromises()
      expect(mocks.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          type: outcome === 'success' ? 'positive' : 'negative',
          message: `components.imageContextMenu.${outcome === 'success' ? 'success' : 'fail'}`,
        }),
      )
    },
  )
})
