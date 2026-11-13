<template>
  <QMenu
    touch-position
    context-menu
  >
    <QList
      :dense="$q.platform.is.desktop"
      style="min-width: 100px"
    >
      <QItem
        v-close-popup
        :dense="$q.platform.is.desktop"
        clickable
        @click="openFile()"
      >
        <QItemSection>
          {{ $t('components.imageContextMenu.open') }}
        </QItemSection>
      </QItem>
      <QSeparator />
      <QItem
        v-if="canShare"
        v-close-popup
        :dense="$q.platform.is.desktop"
        clickable
        @click="onFileShare()"
      >
        <QItemSection>
          {{ $t('components.imageContextMenu.share') }}
        </QItemSection>
      </QItem>
      <QSeparator />
      <QItem
        v-if="canWrite"
        v-close-popup
        :dense="$q.platform.is.desktop"
        clickable
        @click="onCopy()"
      >
        <QItemSection>
          {{ $t('components.imageContextMenu.copy') }}
        </QItemSection>
      </QItem>
    </QList>
  </QMenu>
</template>
<script lang="ts" setup>
import { computed, PropType, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  useQuasar,
  QMenu,
  QList,
  QItem,
  QItemSection,
  QSeparator,
} from 'quasar'
import { open } from '@/shared/lib/urlHelper'
import {
  fileShare,
  canShareFiles,
  getFileFromUrl,
  convertBlobToPng,
} from '@/shared/lib/fileHelper'
import { PNG_MIME_TYPE } from '@/shared/lib/mimeTypes'
import type { ImageType } from '@/shared/model/media'

const props = defineProps({
  image: {
    type: Object as PropType<ImageType>,
    require: true,
    default: () => ({}),
  },
})

const $t = useI18n().t
const $q = useQuasar()

const canWrite =
  typeof navigator.clipboard?.write === 'function' &&
  typeof ClipboardItem === 'function'
const fileURL = ref<string | null>(null)
const file = ref<File | null>(null)
const canShare = computed(() => !!file.value && canShareFiles([file.value]))

function openFile() {
  try {
    open(fileURL.value || props.image.url)
  } catch (error) {
    console.error(error)
    $q.notify({
      type: 'negative',
      message: $t('components.imageContextMenu.fail'),
    })
  }
}

async function onFileShare() {
  if (!file.value) return
  try {
    await fileShare(file.value)
  } catch (error) {
    console.error(error)
    $q.notify({
      type: 'negative',
      message: $t('components.imageContextMenu.fail'),
    })
  }
}

async function onCopy() {
  try {
    // Safari requires write() in the user gesture, before image preparation finishes.
    const pngBlob = (async () => {
      const response = await fetch(props.image.url)
      if (!response.ok) throw new Error('Image download failed.')
      return convertBlobToPng(await response.blob())
    })()
    const clipboardItem = new ClipboardItem(
      {
        [PNG_MIME_TYPE]: pngBlob,
      },
      {
        presentationStyle: 'attachment',
      },
    )
    await navigator.clipboard.write([clipboardItem])
    $q.notify({
      type: 'positive',
      message: $t('components.imageContextMenu.success'),
    })
  } catch (error) {
    console.error(error)
    $q.notify({
      type: 'negative',
      message: $t('components.imageContextMenu.fail'),
    })
  }
}

watch(
  () => props.image.url,
  async (url, _previous, onCleanup) => {
    let disposed = false
    let objectURL: string | undefined
    file.value = null
    fileURL.value = null
    onCleanup(() => {
      disposed = true
      if (objectURL) URL.revokeObjectURL(objectURL)
    })
    try {
      const downloaded = await getFileFromUrl(url)
      if (disposed) return
      file.value = downloaded
      objectURL = URL.createObjectURL(downloaded)
      fileURL.value = objectURL
    } catch (error) {
      if (disposed) return
      console.error(error)
      $q.notify({
        type: 'negative',
        message: $t('components.imageContextMenu.fail'),
      })
    }
  },
  { immediate: true },
)
</script>
