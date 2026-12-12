<script setup lang="ts">
definePageMeta({ layout: false })
useHead({ title: 'Sign in · Playshape' })

const route = useRoute()
const status = useAuthStatus()

const passcode = ref('')
const submitting = ref(false)
const errorMessage = ref('')

const notSetUp = computed(() => status.value?.enabled && !status.value.passcodeSet)

async function onSubmit() {
  if (!passcode.value || submitting.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await login(passcode.value)
    passcode.value = ''
    await navigateTo(safeRedirect(route.query.redirect), { replace: true })
  }
  catch (error: unknown) {
    const statusCode = (error as { statusCode?: number })?.statusCode
    if (statusCode === 429) {
      const seconds = (error as { data?: { data?: { retryAfterSeconds?: number } } })?.data?.data?.retryAfterSeconds
      const minutes = seconds ? Math.ceil(seconds / 60) : 15
      errorMessage.value = `Too many wrong attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
    }
    else if (statusCode === 401) {
      errorMessage.value = 'That passcode is not right.'
    }
    else if (statusCode === 503) {
      errorMessage.value = 'No passcode has been set yet. Run pnpm set-passcode on the server.'
    }
    else {
      errorMessage.value = 'Could not sign in. Check your connection and try again.'
    }
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh flex items-center justify-center bg-default px-4 py-10">
    <div class="w-full max-w-sm space-y-8">
      <div class="flex flex-col items-center gap-3 text-center">
        <AppLogo />
        <h1 class="text-xl font-semibold text-highlighted">
          Sign in
        </h1>
        <p class="text-sm text-muted">
          Enter the passcode for this Playshape server.
        </p>
      </div>

      <UAlert
        v-if="notSetUp"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="Not set up yet"
        description="No passcode has been set. Run pnpm set-passcode on the server, then reload this page."
      />

      <form class="space-y-4" data-testid="login-form" @submit.prevent="onSubmit">
        <UFormField label="Passcode" name="passcode" :error="errorMessage || undefined">
          <UInput
            v-model="passcode"
            type="password"
            name="passcode"
            autocomplete="current-password"
            autofocus
            required
            size="xl"
            class="w-full"
            :disabled="submitting"
          />
        </UFormField>
        <UButton
          type="submit"
          size="xl"
          block
          :loading="submitting"
          :disabled="!passcode"
        >
          Sign in
        </UButton>
      </form>
    </div>
  </div>
</template>
