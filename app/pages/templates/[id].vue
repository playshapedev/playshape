<script setup lang="ts">
import type { UIMessage } from '~/types/chat'
import { VueMonacoEditor } from '@guolao/vue-monaco-editor'

definePageMeta({ noPadding: true })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { setTitle } = useNavbar()

const templateId = route.params.id as string
const { template, pending, error, refresh } = useTemplate(templateId)

const isDefault = computed(() => template.value?.source === 'default')

// Set dynamic navbar title from template name
watch(() => template.value?.name, (name) => {
  if (name) setTitle(name)
}, { immediate: true })

// ─── Use Template (copy default) ─────────────────────────────────────────────

const copying = ref(false)

async function handleUseTemplate() {
  if (!template.value || copying.value) return
  copying.value = true
  try {
    const copy = await copyTemplate(template.value.id)
    toast.add({ title: `Created from "${template.value.name}"`, color: 'success' })
    await clearNuxtData(getTemplatesKey(template.value.kind))
    await router.push(`/templates/${copy.id}`)
  }
  catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    toast.add({ title: 'Failed to create copy', description: message, color: 'error' })
  }
  finally {
    copying.value = false
  }
}

// ─── Delete ──────────────────────────────────────────────────────────────────

const showDeleteModal = ref(false)
const deleting = ref(false)

async function handleDelete() {
  if (!template.value) return
  deleting.value = true
  try {
    const kind = template.value.kind
    await deleteTemplate(template.value.id)
    toast.add({ title: 'Template deleted', color: 'success' })
    // Clear the templates list cache so it refreshes when we navigate back
    await clearNuxtData(getTemplatesKey(kind))
    await router.push('/templates')
  }
  catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    toast.add({ title: 'Failed to delete', description: message, color: 'error' })
  }
  finally {
    deleting.value = false
  }
}

// ─── Edit Name ───────────────────────────────────────────────────────────────

const showEditModal = ref(false)
const editName = ref('')
const editDescription = ref('')
const saving = ref(false)

function openEdit() {
  if (!template.value) return
  editName.value = template.value.name
  editDescription.value = template.value.description || ''
  showEditModal.value = true
}

async function handleSave() {
  if (!template.value || !editName.value.trim()) return
  saving.value = true
  try {
    await updateTemplate(template.value.id, {
      name: editName.value.trim(),
      description: editDescription.value.trim(),
    })
    showEditModal.value = false
    await refresh()
    toast.add({ title: 'Template updated', color: 'success' })
  }
  catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    toast.add({ title: 'Failed to update', description: message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

// ─── Clear Chat ──────────────────────────────────────────────────────────────

const showClearChatModal = ref(false)
const clearing = ref(false)
const chatKey = ref(0)

async function handleClearChat() {
  if (!template.value) return
  clearing.value = true
  try {
    await updateTemplate(template.value.id, { messages: [] })
    showClearChatModal.value = false
    initialChatMessages.value = [] // Reset so re-mount starts fresh
    chatKey.value++ // Force re-mount of TemplateChat
    await refresh()
    toast.add({ title: 'Chat cleared', color: 'success' })
  }
  catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    toast.add({ title: 'Failed to clear chat', description: message, color: 'error' })
  }
  finally {
    clearing.value = false
  }
}

// ─── Layout ──────────────────────────────────────────────────────────────────

const templateChatRef = ref<{ reportPreviewError: (error: string) => void } | null>(null)
const templatePreviewRef = ref<{ generateThumbnail: () => Promise<string | null> } | null>(null)

// Capture initial messages once so the prop reference stays stable across refresh().
// TemplateChat only uses initialMessages in the Chat constructor — it doesn't need
// to react to changes. Passing template.messages directly causes the whole chat to
// re-render on every refresh() because useFetch returns a new array reference each time.
const initialChatMessages = ref<UIMessage[]>([])
watch(() => template.value?.messages, (messages) => {
  if (messages && !initialChatMessages.value.length) {
    initialChatMessages.value = messages as unknown as UIMessage[]
  }
}, { immediate: true })

// ─── Brand Preview ───────────────────────────────────────────────────────────

const { brands: allBrands, defaultBrand } = useBrands()

const selectedBrandId = ref<string | null>(null)

// Auto-select the default brand when brands load
watch(defaultBrand, (brand) => {
  if (brand && selectedBrandId.value === null) {
    selectedBrandId.value = brand.id
  }
}, { immediate: true })

const selectedBrand = computed(() =>
  allBrands.value?.find(b => b.id === selectedBrandId.value) ?? null,
)

// Only show brand menu when there are multiple brands to choose from
const brandMenuItems = computed(() => {
  const brands = (allBrands.value || []).map(b => ({
    label: b.isDefault ? `${b.name} (Default)` : b.name,
    trailingIcon: selectedBrandId.value === b.id ? 'i-lucide-check' : undefined,
    onSelect: () => { selectedBrandId.value = b.id },
  }))
  if (!brands.length) return []
  return [brands]
})

// ─── Interface: Activity Slot Preview ────────────────────────────────────────

const isInterface = computed(() => template.value?.kind === 'interface')

// Fetch activity templates for the slot selector (only when editing an interface)
const { templates: activityTemplates } = useTemplates('activity')

// Only show activity templates that have a component to preview
const availableActivities = computed(() =>
  (activityTemplates.value || []).filter(t => t.component),
)

// The selected activity template ID for the slot preview
const selectedActivityId = ref<string | null>(null)

// Auto-select the first available activity when list loads
watch(availableActivities, (activities) => {
  if (activities.length && !selectedActivityId.value && activities[0]) {
    selectedActivityId.value = activities[0].id
  }
}, { immediate: true })

const selectedActivity = computed(() =>
  availableActivities.value.find(t => t.id === selectedActivityId.value) ?? null,
)

// Items for the activity selector dropdown
const activitySelectorItems = computed(() => [
  { label: 'No activity', value: '__none__' },
  ...availableActivities.value.map(a => ({ label: a.name, value: a.id })),
])

// Build the slotContent prop for TemplatePreview
const slotContent = computed(() => {
  if (!isInterface.value || !selectedActivity.value?.component) return null
  return {
    sfc: selectedActivity.value.component,
    data: (selectedActivity.value.sampleData as Record<string, unknown>) || {},
    dependencies: (selectedActivity.value.dependencies as Array<{ name: string; url: string; global: string }>) || [],
    inputSchema: (selectedActivity.value.inputSchema as Array<{ id: string; type: string; label: string; fields?: unknown[] }>) || [],
    name: selectedActivity.value.name,
  }
})

const chatPosition = ref<'left' | 'right'>(
  (typeof localStorage !== 'undefined' && localStorage.getItem('playshape:template-chat-position') as 'left' | 'right') || 'left',
)

function toggleChatPosition() {
  chatPosition.value = chatPosition.value === 'left' ? 'right' : 'left'
  localStorage.setItem('playshape:template-chat-position', chatPosition.value)
}

// ─── Resizable Panels ────────────────────────────────────────────────────────

const STORAGE_KEY = 'playshape:template-chat-width'
const DEFAULT_CHAT_PCT = 30 // percentage
const MIN_CHAT_PCT = 20
const MAX_CHAT_PCT = 60

const containerRef = ref<HTMLElement | null>(null)
const chatWidthPct = ref(
  parseFloat(typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) || '' : '') || DEFAULT_CHAT_PCT,
)

const isDragging = ref(false)

// Phone layout: chat and preview become tabs instead of a resizable split.
const isPhone = useIsPhone()
const mobilePane = ref<'chat' | 'preview'>('chat')

function onResizeStart(e: PointerEvent) {
  e.preventDefault()
  isDragging.value = true

  const container = containerRef.value
  if (!container) return

  const onMove = (ev: PointerEvent) => {
    const rect = container.getBoundingClientRect()
    let pct: number
    if (chatPosition.value === 'left') {
      pct = ((ev.clientX - rect.left) / rect.width) * 100
    }
    else {
      pct = ((rect.right - ev.clientX) / rect.width) * 100
    }
    chatWidthPct.value = Math.min(MAX_CHAT_PCT, Math.max(MIN_CHAT_PCT, pct))
  }

  const onUp = () => {
    isDragging.value = false
    localStorage.setItem(STORAGE_KEY, chatWidthPct.value.toFixed(1))
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', onUp)
  }

  document.addEventListener('pointermove', onMove)
  document.addEventListener('pointerup', onUp)
}

// ─── Data Form ───────────────────────────────────────────────────────────────

const showDataForm = ref(false)
const showTemplateSource = ref(false)

interface InputField {
  id: string
  type: string
  label: string
  default?: unknown
  options?: string[]
  placeholder?: string
  required?: boolean
  min?: number
  max?: number
  fields?: InputField[]
}

const formData = ref<Record<string, unknown>>({})

// Computed input schema typed properly
const inputFields = computed<InputField[]>(() => (template.value?.inputSchema as InputField[]) || [])

// When the template data changes (initial load or after update_template tool),
// replace formData with the persisted sampleData from the database.
// Skip auto-save when this happens (the data just came from the DB).
let skipNextSave = false

watch(() => template.value?.sampleData, (sampleData) => {
  if (sampleData && typeof sampleData === 'object') {
    skipNextSave = true
    formData.value = { ...sampleData as Record<string, unknown> }
  }
}, { immediate: true })

// ─── Auto-save sample data ──────────────────────────────────────────────────

const saveStatus = ref<'idle' | 'saving' | 'saved'>('idle')
let saveTimeout: ReturnType<typeof setTimeout> | undefined
let savedTimeout: ReturnType<typeof setTimeout> | undefined

async function persistSampleData() {
  if (!template.value) return
  saveStatus.value = 'saving'
  try {
    await updateTemplate(template.value.id, { sampleData: formData.value })
    saveStatus.value = 'saved'
    // Reset to idle after 2 seconds
    clearTimeout(savedTimeout)
    savedTimeout = setTimeout(() => {
      saveStatus.value = 'idle'
    }, 2000)
  }
  catch {
    saveStatus.value = 'idle'
  }
}

// Debounced save: triggers 1 second after user stops editing
watch(formData, () => {
  if (skipNextSave) {
    skipNextSave = false
    return
  }
  clearTimeout(saveTimeout)
  saveTimeout = setTimeout(persistSampleData, 1000)
}, { deep: true })

// ─── Source Editor ───────────────────────────────────────────────────────────

const sourceCode = ref('')
const sourceSaveStatus = ref<'idle' | 'saving' | 'saved'>('idle')
let skipNextSourceSave = false
let sourceTimeout: ReturnType<typeof setTimeout> | undefined
let sourceSavedTimeout: ReturnType<typeof setTimeout> | undefined

// Sync source code from template (initial load and after AI updates)
watch(() => template.value?.component, (component) => {
  if (component !== undefined) {
    skipNextSourceSave = true
    sourceCode.value = component || ''
  }
}, { immediate: true })

async function persistSourceCode() {
  if (!template.value) return
  sourceSaveStatus.value = 'saving'
  try {
    await updateTemplate(template.value.id, { component: sourceCode.value })
    sourceSaveStatus.value = 'saved'
    clearTimeout(sourceSavedTimeout)
    sourceSavedTimeout = setTimeout(() => {
      sourceSaveStatus.value = 'idle'
    }, 2000)
    // Refresh to update the preview
    await refresh()
  }
  catch {
    sourceSaveStatus.value = 'idle'
  }
}

// Debounced save for source code
watch(sourceCode, () => {
  if (skipNextSourceSave) {
    skipNextSourceSave = false
    return
  }
  clearTimeout(sourceTimeout)
  sourceTimeout = setTimeout(persistSourceCode, 1500) // slightly longer debounce for code
})

// Monaco editor theme based on color mode
const colorMode = useColorMode()
const monacoTheme = computed(() => colorMode.value === 'dark' ? 'vs-dark' : 'vs')

// ─── Preview Error Feedback ──────────────────────────────────────────────────

function onPreviewError(error: string | null) {
  if (error) {
    templateChatRef.value?.reportPreviewError(error)
  }
}

// ─── Thumbnail Generation ────────────────────────────────────────────────────

/**
 * Called when the `update_template` tool fires (@update from TemplateChat).
 * Refreshes template data, then generates and saves a thumbnail.
 */
async function onTemplateUpdated() {
  await refresh()
  // Wait for Vue to re-render and the preview iframe to update
  // The iframe needs time to compile and render the new component
  await nextTick()
  setTimeout(() => generateAndSaveThumbnail(), 500)
}

async function generateAndSaveThumbnail() {
  if (!template.value?.id || !template.value.component) return
  try {
    const thumbnail = await templatePreviewRef.value?.generateThumbnail()
    if (thumbnail) {
      await updateTemplate(template.value.id, { thumbnail })
    }
  }
  catch (err) {
    // Thumbnail generation is non-critical — log and move on
    console.warn('[Thumbnail] Generation failed:', err)
  }
}
</script>

<template>
  <!-- Navbar actions -->
  <Teleport defer to="#navbar-actions">
    <!-- Default template: show "Use Template" button only -->
    <template v-if="isDefault">
      <UButton
        label="Use This Template"
        icon="i-lucide-copy"
        :loading="copying"
        @click="handleUseTemplate"
      />
    </template>
    <!-- User template: full editor controls -->
    <template v-else>
      <UTooltip text="Swap layout">
        <UButton
          :icon="chatPosition === 'left' ? 'i-lucide-panel-right-open' : 'i-lucide-panel-left-open'"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="toggleChatPosition"
        />
      </UTooltip>
      <UTooltip text="Clear chat">
        <UButton
          icon="i-lucide-message-square-x"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="showClearChatModal = true"
        />
      </UTooltip>
      <UButton
        icon="i-lucide-pencil"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="openEdit"
      />
      <UButton
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        size="sm"
        @click="showDeleteModal = true"
      />
    </template>
  </Teleport>

  <!-- Loading (initial load only — never unmount the editor for a refresh) -->
  <div v-if="!template && pending" class="flex items-center justify-center py-12">
    <UIcon name="i-lucide-loader-2" class="size-6 animate-spin text-muted" />
  </div>

  <!-- Error -->
  <EmptyState
    v-else-if="!template && error"
    icon="i-lucide-alert-circle"
    title="Template not found"
    description="This template may have been deleted."
  >
    <UButton label="Back to Templates" to="/templates" />
  </EmptyState>

  <!-- Default template: read-only preview -->
  <div
    v-else-if="template && isDefault"
    class="flex flex-col h-full overflow-hidden"
  >
    <!-- Info bar -->
    <div class="shrink-0 border-b border-default bg-elevated/50 px-4 py-3 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <UBadge label="Default Template" color="primary" variant="subtle" size="sm" />
        <p v-if="template.description" class="text-sm text-muted truncate">{{ template.description }}</p>
      </div>
      <UButton
        label="Use This Template"
        icon="i-lucide-copy"
        :loading="copying"
        @click="handleUseTemplate"
      />
    </div>

    <!-- Full-size preview -->
    <div class="flex-1 min-h-0">
      <TemplatePreview
        :component-source="template.component || ''"
        :data="(template.sampleData as Record<string, unknown>) || {}"
        :input-schema="(template.inputSchema as any[]) || []"
        :dependencies="(template.dependencies as any[]) || []"
        :tools="(template.tools as string[]) || []"
        :brand="selectedBrand"
      />
    </div>
  </div>

  <!-- Editor (user templates only) -->
  <div
    v-else-if="template"
    ref="containerRef"
    class="flex h-full overflow-hidden"
    :class="[
      isPhone ? 'flex-col' : chatPosition === 'right' ? 'flex-row-reverse' : 'flex-row',
      isDragging ? 'select-none' : '',
    ]"
  >
    <MobilePaneTabs v-if="isPhone" v-model="mobilePane" />

    <!-- Chat Panel -->
    <div
      v-show="!isPhone || mobilePane === 'chat'"
      class="flex flex-col overflow-hidden"
      :class="isPhone ? 'flex-1 min-h-0 w-full' : 'shrink-0'"
      :style="isPhone ? undefined : { width: chatWidthPct + '%' }"
      data-testid="chat-pane"
    >
      <TemplateChat
        :key="chatKey"
        ref="templateChatRef"
        :template-id="template.id"
        :initial-messages="initialChatMessages"
        :initial-token-usage="{
          totalTokens: template.totalTokens,
          promptTokens: template.totalPromptTokens,
          completionTokens: template.totalCompletionTokens,
        }"
        @update="onTemplateUpdated"
      />
    </div>

    <!-- Resize Handle -->
    <div
      v-if="!isPhone"
      class="shrink-0 w-px border-l border-default relative group cursor-col-resize hover:border-primary active:border-primary transition-colors"
      @pointerdown="onResizeStart"
    >
      <div class="absolute inset-y-0 -left-1 -right-1" />
    </div>

    <!-- Preview Panel -->
    <div
      v-show="!isPhone || mobilePane === 'preview'"
      class="flex-1 min-w-0 min-h-0 flex flex-col relative"
      data-testid="preview-pane"
    >
      <!-- Drag overlay: prevents the iframe from stealing pointer events during resize -->
      <div v-if="isDragging" class="absolute inset-0 z-10" />
      <TemplatePreview
        ref="templatePreviewRef"
        :component-source="template.component || ''"
        :data="formData"
        :input-schema="inputFields"
        :dependencies="(template.dependencies as any[]) || []"
        :tools="(template.tools as string[]) || []"
        :slot-content="slotContent"
        :brand="selectedBrand"
        @error="onPreviewError"
      >
        <template #header-actions>
          <!-- Brand selector (only show when multiple brands exist) -->
          <UDropdownMenu v-if="allBrands && allBrands.length > 1" :items="brandMenuItems" size="xs">
            <UTooltip :text="selectedBrand?.name || 'Select brand'">
              <UButton
                icon="i-lucide-palette"
                size="xs"
                variant="ghost"
                color="primary"
              />
            </UTooltip>
          </UDropdownMenu>
          <!-- Activity selector for interface templates -->
          <USelectMenu
            v-if="isInterface && availableActivities.length"
            :model-value="selectedActivityId ?? '__none__'"
            :items="activitySelectorItems"
            value-key="value"
            placeholder="Select activity..."
            class="w-40"
            size="xs"
            @update:model-value="selectedActivityId = $event === '__none__' ? null : $event"
          />
          <!-- Save status indicator -->
          <Transition
            enter-active-class="transition-opacity duration-200"
            leave-active-class="transition-opacity duration-300"
            enter-from-class="opacity-0"
            leave-to-class="opacity-0"
          >
            <span v-if="saveStatus === 'saving'" class="flex items-center gap-1 text-xs text-muted">
              <UIcon name="i-lucide-loader-2" class="size-3 animate-spin" />
              Saving...
            </span>
            <span v-else-if="saveStatus === 'saved'" class="flex items-center gap-1 text-xs text-success">
              <UIcon name="i-lucide-check" class="size-3" />
              Saved
            </span>
          </Transition>
          <UButton
            v-if="template.component"
            icon="i-lucide-code"
            size="xs"
            variant="ghost"
            color="neutral"
            @click="showTemplateSource = true"
          />
          <UButton
            v-if="inputFields.length"
            icon="i-lucide-sliders-horizontal"
            size="xs"
            variant="ghost"
            color="neutral"
            @click="showDataForm = true"
          />
        </template>
      </TemplatePreview>
    </div>
  </div>

  <!-- Edit modal -->
  <UModal v-model:open="showEditModal">
    <template #header>
      <h3 class="text-lg font-semibold">Edit Template</h3>
    </template>
    <template #body>
      <div class="space-y-4">
        <UFormField label="Name" required>
          <UInput v-model="editName" placeholder="Template name" autofocus @keydown.enter="handleSave" />
        </UFormField>
        <UFormField label="Description">
          <UTextarea v-model="editDescription" placeholder="Brief description..." :rows="3" />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton label="Cancel" color="neutral" variant="ghost" @click="showEditModal = false" />
        <UButton label="Save" :loading="saving" :disabled="!editName.trim()" @click="handleSave" />
      </div>
    </template>
  </UModal>

  <!-- Delete confirmation -->
  <ConfirmModal
    v-model:open="showDeleteModal"
    title="Delete Template"
    :description="`Are you sure you want to delete &quot;${template?.name}&quot;? This action cannot be undone.`"
    confirm-label="Delete"
    confirm-color="error"
    :loading="deleting"
    @confirm="handleDelete"
  />

  <!-- Clear chat confirmation -->
  <ConfirmModal
    v-model:open="showClearChatModal"
    title="Clear Chat"
    description="This will clear the conversation history. The template's input schema and component will be preserved."
    confirm-label="Clear"
    confirm-color="error"
    :loading="clearing"
    @confirm="handleClearChat"
  />

  <!-- Data form slideover -->
  <USlideover v-model:open="showDataForm" title="Template Data" description="Edit the data passed to the template preview." side="right">
    <template #body>
      <TemplateDataForm
        v-model="formData"
        :fields="inputFields"
      />
    </template>
  </USlideover>

  <!-- Template source slideover -->
  <USlideover v-model:open="showTemplateSource" title="Template Source" side="right" :ui="{ content: 'max-w-2xl' }">
    <template #description>
      <div class="flex items-center gap-2">
        <span>Edit the Vue component source code.</span>
        <Transition
          enter-active-class="transition-opacity duration-200"
          leave-active-class="transition-opacity duration-300"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <span v-if="sourceSaveStatus === 'saving'" class="flex items-center gap-1 text-xs text-muted">
            <UIcon name="i-lucide-loader-2" class="size-3 animate-spin" />
            Saving...
          </span>
          <span v-else-if="sourceSaveStatus === 'saved'" class="flex items-center gap-1 text-xs text-success">
            <UIcon name="i-lucide-check" class="size-3" />
            Saved
          </span>
        </Transition>
      </div>
    </template>
    <template #body>
      <ClientOnly>
        <VueMonacoEditor
          v-if="template?.component"
          v-model:value="sourceCode"
          language="html"
          :theme="monacoTheme"
          :options="{
            automaticLayout: true,
            minimap: { enabled: false },
            wordWrap: 'on',
            fontSize: 13,
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            tabSize: 2,
            renderWhitespace: 'selection',
          }"
          class="h-[calc(100vh-8rem)] rounded-lg overflow-hidden"
        />
        <div v-else class="flex flex-col items-center justify-center h-64 text-muted">
          <UIcon name="i-lucide-file-code" class="size-8 mb-2" />
          <p class="text-sm">No component generated yet.</p>
          <p class="text-xs text-dimmed mt-1">Start a conversation to generate a template.</p>
        </div>
        <template #fallback>
          <div class="flex items-center justify-center h-64">
            <UIcon name="i-lucide-loader-2" class="size-6 animate-spin text-muted" />
          </div>
        </template>
      </ClientOnly>
    </template>
  </USlideover>
</template>
