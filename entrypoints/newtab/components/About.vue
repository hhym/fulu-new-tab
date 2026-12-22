<script setup lang="ts">
import { useDateFormat, useNow } from '@vueuse/core'

import Github from '~icons/fa7-brands/github'
import Issue from '~icons/ic/round-error-outline'

import { browser } from 'wxt/browser'

import { version } from '@/package.json'

import BaseDialog from '@newtab/components/BaseDialog.vue'

const year = useDateFormat(useNow(), 'YYYY')

const opened = defineModel<boolean>({ required: true })
</script>

<template>
  <base-dialog v-model="opened" container-class="about__dialog noselect">
    <section>
      <div class="ext-icon">
        <a href="https://github.com/hhym/fulu-new-tab" target="_blank">
          <div class="ext-icon__container"></div>
        </a>
      </div>
      <h1 class="ext-name">{{ browser.i18n.getMessage('extension_name') }}</h1>
      <div class="ext-version">{{ version }}</div>
      <div class="copyright">
        ©&nbsp;{{ year }}&nbsp;
        <el-link underline="never" href="https://github.com/hhym"> hhym </el-link>
      </div>
      <el-space class="ext-links" :size="12">
        <el-link underline="never" target="_blank" href="https://github.com/hhym/fulu-new-tab/">
          <el-icon :size="20"><Github /></el-icon>
        </el-link>
        <el-link
          :underline="'never'"
          target="_blank"
          href="https://github.com/hhym/fulu-new-tab/issues/new"
        >
          <el-icon :size="20"><Issue /></el-icon>
        </el-link>
      </el-space>
    </section>
  </base-dialog>
</template>

<style lang="scss">
.about__dialog {
  --about-icon-background: var(--el-fill-color-extra-light);

  .ext-icon {
    width: 100%;

    &__container {
      width: 55px;
      height: 55px;
      margin: 0 auto;
      background-color: var(--about-icon-background);
      background-image: url('@/assets/icon.svg');
      background-repeat: no-repeat;
      background-position: center;
      background-size: 80%;
      border: var(--el-border);
      border-radius: var(--le-radius-surface);
    }
  }

  .ext-name {
    font-size: var(--el-font-size-large);
    text-align: center;
  }

  .ext-version {
    width: min-content;
    padding: 3px 8px;
    margin: 0 auto;
    margin-bottom: 18px;
    font-size: var(--el-font-size-small);
    color: var(--el-color-primary);
    background-color: color-mix(in oklch, var(--el-color-primary-light-8), transparent 10%);
    border-radius: var(--le-radius-tiny);
  }

  .ext-links {
    display: flex;
    justify-content: center;
    margin: 18px 0;
  }

  .copyright {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--el-font-size-small);
    color: var(--el-text-color-secondary);

    .el-link:not(:hover) {
      color: inherit;
    }
  }
}

html.colorful .about__dialog {
  --about-icon-background: var(--el-color-primary-light-8);
}
</style>
