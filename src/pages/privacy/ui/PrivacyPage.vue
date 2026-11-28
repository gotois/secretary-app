<template>
  <QPage>
    <QScrollArea
      visible
      class="absolute-full fit q-pl-md q-pr-md"
    >
      <p v-if="oidcSession.isLoggedIn">
        <a :href="licenceUrl">{{ $t('pages.privacy.licenceDownload') }}</a>
      </p>
      <PrivacyComponent
        class="overflow-auto"
        :class="$q.dark.isActive ? 'bg-dark text-white' : 'bg-white text-black'"
      />
    </QScrollArea>
  </QPage>
</template>
<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMeta, useQuasar, QScrollArea, QPage } from 'quasar'
import useOidcSession from '@/entities/oidc-session'

const $t = useI18n().t
const $q = useQuasar()
const oidcSession = useOidcSession()
// Web selects the personal PDF using its session cookie.
const licenceUrl = import.meta.env.server + '/licence.pdf'

const PrivacyComponent = defineAsyncComponent(
  () => import('./PrivacyComponent.vue'),
)
const metaData = {
  'title': $t('pages.privacy.title'),
  'og:title': $t('pages.privacy.title'),
}

useMeta(metaData)
</script>
<style lang="scss" scoped>
::v-deep(h1) {
  font-size: large;
  line-height: 1rem;
}
::v-deep(h2) {
  font-size: larger;
  line-height: 1rem;
}
::v-deep(h3) {
  font-size: medium;
  line-height: 1rem;
}
</style>
