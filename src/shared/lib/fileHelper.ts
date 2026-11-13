import { uid } from 'quasar'
import { getFileExt } from './dataHelper'
import { PNG_MIME_TYPE } from './mimeTypes'

type FileLike = File | Blob

export function readFilePromise(file: FileLike): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = (error) => {
      reject(error)
    }
    reader.onloadend = () => {
      resolve(String(reader.result))
    }
    reader.readAsDataURL(file)
  })
}

export function readFilesPromise(files: FileLike[]) {
  const promises = []
  for (const file of files) {
    const promise = readFilePromise(file)
    promises.push(promise)
  }
  return Promise.all(promises) as Promise<string[]>
}

export const canShare =
  typeof navigator.share === 'function' &&
  typeof navigator.canShare === 'function'

export function canShareFiles(files: File[]): boolean {
  if (
    !files.length ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  )
    return false
  try {
    // Check files alone: an unsupported files member must not pass via title.
    return navigator.canShare({ files })
  } catch {
    return false
  }
}

export async function filesShare(files: File[], title?: string) {
  const shareData = {
    title: title ?? 'Files',
    files: files,
  }
  if (!canShareFiles(files)) {
    throw new Error('Specified data cannot be shared.')
  }
  try {
    return await navigator.share(shareData)
  } catch (error: unknown) {
    if (!(error instanceof DOMException) || error.name !== 'AbortError') {
      throw error
    }
  }
}

export async function fileShare(file: File, title?: string) {
  const shareData = {
    title: title ?? file.name,
    files: [file],
  }
  if (!canShareFiles([file])) {
    throw new Error('Specified data cannot be shared.')
  }
  try {
    return await navigator.share(shareData)
  } catch (error: unknown) {
    if (!(error instanceof DOMException) || error.name !== 'AbortError') {
      throw error
    }
  }
}

export async function getFileFromUrl(url: string, name?: string) {
  const base64Response = await fetch(url)
  if (!base64Response.ok) throw new Error('File download failed.')
  const blob = await base64Response.blob()

  return new File([blob], name ?? `file_${uid()}.${getFileExt(blob.type)}`, {
    type: blob.type,
  })
}

export async function convertBlobToPng(blob: FileLike) {
  const imageBitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = imageBitmap.width
    canvas.height = imageBitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image conversion is unavailable.')
    ctx.drawImage(imageBitmap, 0, 0)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((png) => {
        if (png) resolve(png)
        else reject(new Error('PNG conversion failed.'))
      }, PNG_MIME_TYPE),
    )
  } finally {
    imageBitmap.close()
  }
}
