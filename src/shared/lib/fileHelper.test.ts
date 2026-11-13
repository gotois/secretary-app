import { afterEach, describe, expect, test, vi } from 'vitest'
import { canShareFiles, fileShare, filesShare } from './fileHelper'

function setNavigatorShare(
  canShare: (data?: ShareData) => boolean,
  share: (data?: ShareData) => Promise<void>,
) {
  Object.defineProperties(navigator, {
    canShare: { configurable: true, value: canShare },
    share: { configurable: true, value: share },
  })
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'canShare')
  Reflect.deleteProperty(navigator, 'share')
})

describe('filesShare', () => {
  test('passes exact files and a custom title to Web Share', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const files = [new File(['agenda'], 'agenda.txt', { type: 'text/plain' })]
    setNavigatorShare(
      vi.fn(() => true),
      share,
    )

    await filesShare(files, 'Task 42')

    expect(share).toHaveBeenCalledWith({ title: 'Task 42', files })
  })

  test('uses the default title and rejects unsupported data', async () => {
    const canShare = vi.fn(() => false)
    const share = vi.fn().mockResolvedValue(undefined)
    const files = [new File(['agenda'], 'agenda.txt')]
    setNavigatorShare(canShare, share)

    await expect(filesShare(files)).rejects.toThrow(
      'Specified data cannot be shared.',
    )
    expect(canShare).toHaveBeenCalledWith({ files })
    expect(share).not.toHaveBeenCalled()
  })

  test('treats user cancellation as a successful no-op', async () => {
    const share = vi
      .fn()
      .mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    setNavigatorShare(
      vi.fn(() => true),
      share,
    )

    await expect(
      filesShare([new File(['a'], 'a.txt')]),
    ).resolves.toBeUndefined()
  })

  test('rethrows non-cancellation errors', async () => {
    const error = new Error('Share failed')
    setNavigatorShare(
      vi.fn(() => true),
      vi.fn().mockRejectedValue(error),
    )

    await expect(filesShare([new File(['a'], 'a.txt')])).rejects.toBe(error)
  })

  test.each(['share', 'canShare'])(
    'rejects gracefully without navigator.%s',
    async (method) => {
      setNavigatorShare(
        vi.fn(() => true),
        vi.fn(),
      )
      Reflect.deleteProperty(navigator, method)
      const file = new File(['a'], 'a.txt')
      expect(canShareFiles([file])).toBe(false)
      await expect(fileShare(file)).rejects.toThrow(
        'Specified data cannot be shared.',
      )
    },
  )

  test('checks the exact files without letting title bypass file support', async () => {
    const file = new File(['a'], 'a.txt')
    const canShare = vi.fn((data?: ShareData) => !data?.files)
    const share = vi.fn()
    setNavigatorShare(canShare, share)
    expect(canShareFiles([file])).toBe(false)
    await expect(fileShare(file)).rejects.toThrow(
      'Specified data cannot be shared.',
    )
    expect(share).not.toHaveBeenCalled()
  })
})
