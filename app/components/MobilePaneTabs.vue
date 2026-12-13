<script setup lang="ts">
/**
 * Chat / Preview switcher shown above the editors on phone-width screens,
 * where the two panes don't fit side by side.
 */
withDefaults(defineProps<{
  previewLabel?: string
  previewIcon?: string
}>(), {
  previewLabel: 'Preview',
  previewIcon: 'i-lucide-eye',
})

const pane = defineModel<'chat' | 'preview'>({ required: true })
</script>

<template>
  <div
    class="shrink-0 grid grid-cols-2 gap-1 p-1 mx-3 my-2 rounded-lg bg-elevated"
    role="tablist"
    aria-label="Editor panes"
    data-testid="mobile-pane-tabs"
  >
    <button
      v-for="tab in [
        { value: 'chat' as const, label: 'Chat', icon: 'i-lucide-message-square' },
        { value: 'preview' as const, label: previewLabel, icon: previewIcon },
      ]"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="pane === tab.value"
      :data-testid="`pane-tab-${tab.value}`"
      class="flex min-h-11 items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors"
      :class="pane === tab.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted'"
      @click="pane = tab.value"
    >
      <UIcon :name="tab.icon" class="size-4" />
      {{ tab.label }}
    </button>
  </div>
</template>
