<script setup lang="ts">
import { useTranslation } from 'i18next-vue'

import { builtInApps, resolveBuiltInAppId, type BuiltInAppId } from '@/shared/builtinApps'
import { useQuickLinksStore } from '@/shared/quickLinks'

import BaseDialog from './BaseDialog.vue'

const opened = defineModel<boolean>({ required: true })
const { t } = useTranslation('newtab')
const store = useQuickLinksStore()
const apps = Object.values(builtInApps)

const isAdded = (id: BuiltInAppId) =>
  store.items.some((item) => resolveBuiltInAppId(item) === id)

async function toggleApp(id: BuiltInAppId) {
  await store.setBuiltInAppEnabled(id, !isAdded(id))
}
</script>

<template>
  <base-dialog
    v-model="opened"
    :title="t('builtinApps.title')"
    width="420px"
    container-class="builtin-apps-dialog"
  >
    <div class="builtin-apps-grid">
      <div v-for="app in apps" :key="app.id" class="builtin-app-card">
        <el-icon :size="60" :alt="t(app.titleKey)">
          <img :src="app.iconUrl" />
        </el-icon>
        <strong>{{ t(app.titleKey) }}</strong>
        <el-button
          :type="isAdded(app.id) ? 'danger' : 'primary'"
          plain
          @click="toggleApp(app.id)"
        >
          {{ t(isAdded(app.id) ? 'builtinApps.remove' : 'builtinApps.add') }}
        </el-button>
      </div>
    </div>
  </base-dialog>
</template>

<style>
.builtin-apps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 12px;
  margin-top: 20px;
}

.builtin-app-card {
  display: grid;
  gap: 10px;
  justify-items: center;
  padding: 18px;
  background: var(--el-fill-color-light);
  border-radius: 12px;

  .el-icon {
    padding: 15px;
    background-color: var(--el-color-primary-light-8);
    border-radius: 50%;
  }

  .el-button {
    font-size: 13px;
  }
}
</style>
