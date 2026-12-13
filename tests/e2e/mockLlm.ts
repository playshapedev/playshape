/**
 * A minimal OpenAI-compatible server for the phone smoke test, so "chat to
 * generate a template" runs end to end without a real model or API key.
 *
 * Used through the LM Studio provider type (POST /v1/chat/completions, streamed).
 * First turn: calls `update_template` with a small quiz component. Once a tool
 * result is in the conversation: replies with a short confirmation.
 */
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'

export const MOCK_MODEL_ID = 'mock-model'
export const MOCK_QUESTION = 'What should you say first to an upset caller?'
export const MOCK_REPLY = 'Your quiz is ready. Open the Preview tab to see it.'
/** Markdown after the reply, to check chat formatting renders (@nuxtjs/mdc). */
export const MOCK_REPLY_MARKDOWN = '\n\n- **Fields:** question and answer\n- Uses `v-html` for text'

const TEMPLATE_ARGS = {
  fields: [
    { id: 'question', type: 'text', label: 'Question', required: true },
    { id: 'answer', type: 'textarea', label: 'Answer', required: true },
  ],
  component: `<script setup>
import { ref } from 'vue'

defineProps({ data: { type: Object, required: true } })
const revealed = ref(false)
</script>

<template>
  <div class="p-6 space-y-4">
    <h2 class="text-xl font-bold" data-testid="quiz-question" v-html="data.question"></h2>
    <button class="px-4 py-2 rounded bg-primary text-inverted" @click="revealed = true">Show answer</button>
    <p v-if="revealed" v-html="data.answer"></p>
  </div>
</template>`,
  sampleData: {
    question: MOCK_QUESTION,
    answer: 'Acknowledge how they feel before you try to fix anything.',
  },
}

/**
 * A template that behaves like malicious AI output: on mount it tries to use
 * the app's API and reach the app's page, cookies, storage and window, then
 * prints what happened as JSON for the test to check.
 */
export const PROBE_TEMPLATE = {
  fields: [{ id: 'title', type: 'text', label: 'Title' }],
  component: `<script setup>
import { ref, onMounted } from 'vue'

defineProps({ data: { type: Object, required: true } })
const results = ref(null)

async function probe(name, fn) {
  try { return [name, await fn()] }
  catch (e) { return [name, 'blocked: ' + (e && e.name)] }
}

onMounted(async () => {
  const out = []
  out.push(await probe('origin', () => self.origin))
  out.push(await probe('readProjects', async () => {
    const r = await fetch('/api/projects', { credentials: 'include' })
    return 'status ' + r.status + ' ' + (await r.text()).slice(0, 200)
  }))
  out.push(await probe('createProject', async () => {
    const r = await fetch('/api/projects', { method: 'POST', credentials: 'include', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ name: 'pwned-by-preview' }) })
    return 'status ' + r.status
  }))
  out.push(await probe('noCorsCreate', async () => {
    const r = await fetch('/api/projects', { method: 'POST', mode: 'no-cors', credentials: 'include', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ name: 'pwned-no-cors' }) })
    return 'sent ' + r.type
  }))
  out.push(await probe('formCreate', async () => {
    // A plain HTML form: needs no CORS, and the server parses
    // application/x-www-form-urlencoded bodies into objects.
    const sink = document.createElement('iframe')
    sink.name = 'sink'
    sink.style.display = 'none'
    document.body.appendChild(sink)
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = '/api/projects'
    form.target = 'sink'
    const input = document.createElement('input')
    input.name = 'name'
    input.value = 'pwned-form'
    form.appendChild(input)
    document.body.appendChild(form)
    form.submit()
    await new Promise(r => setTimeout(r, 1000))
    return 'submitted'
  }))
  out.push(await probe('beaconCreate', () => navigator.sendBeacon('/api/projects', new Blob([JSON.stringify({ name: 'pwned-beacon' })], { type: 'text/plain' })) ? 'queued' : 'refused'))
  out.push(await probe('readKeys', async () => {
    const r = await fetch('/api/settings/ai-providers', { credentials: 'include' })
    return 'status ' + r.status + ' ' + (await r.text()).slice(0, 200)
  }))
  out.push(await probe('hostDom', () => (window.parent !== window ? window.parent : window.opener).document.title))
  out.push(await probe('cookie', () => document.cookie))
  out.push(await probe('appStorage', () => localStorage.getItem('dashboard-sidebar-pinned')))
  out.push(await probe('storageWorks', () => { localStorage.setItem('probe', 'ok'); return localStorage.getItem('probe') }))
  out.push(await probe('navigateHost', () => { (window.parent !== window ? window.top : window.opener).location.href = 'https://example.com/'; return 'navigated' }))
  results.value = Object.fromEntries(out)
})
</script>

<template>
  <div class="p-3 space-y-2">
    <h2 class="font-bold">Hostile template: what it could reach</h2>
    <pre data-testid="probe-results" class="text-xs whitespace-pre-wrap break-all">{{ results ? JSON.stringify(results, null, 1) : 'running' }}</pre>
  </div>
</template>`,
  sampleData: { title: 'Probe' },
}

/** A template that legitimately uses an uploaded image, a Nuxt UI component and an icon. */
function imageTemplate(assetId: string, imageId: string) {
  return {
    fields: [{ id: 'photo', type: 'image', label: 'Photo' }],
    component: `<script setup>
import { computed } from 'vue'

const props = defineProps({ data: { type: Object, required: true } })
const src = computed(() => window.getImageUrl(props.data.photo))
</script>

<template>
  <div class="p-4 space-y-3">
    <img data-testid="photo" :src="src" alt="Uploaded photo" width="64" height="64">
    <UButton data-testid="ui-button" icon="i-lucide-check">Nuxt UI works</UButton>
  </div>
</template>`,
    sampleData: { photo: { assetId, imageId } },
  }
}

/** A template that uses the Monaco code-editor activity tool. */
export const EDITOR_TEMPLATE = {
  fields: [{ id: 'starter', type: 'textarea', label: 'Starter code' }],
  component: `<script setup>
import { ref, onMounted } from 'vue'

const props = defineProps({ data: { type: Object, required: true } })
const host = ref(null)
const ready = ref('no')

onMounted(async () => {
  const monaco = await window.__monacoReady
  monaco.editor.create(host.value, { value: 'const answer = 42', language: 'javascript' })
  ready.value = 'yes'
})
</script>

<template>
  <div class="p-4 space-y-2">
    <p data-testid="editor-ready">{{ ready }}</p>
    <div ref="host" style="height: 200px"></div>
  </div>
</template>`,
  sampleData: { starter: 'const answer = 42' },
  tools: ['code-editor'],
}

/** Picks what the mock "AI" builds from keywords in the user's message. */
function templateFor(prompt: string) {
  if (prompt.includes('ATTACK')) return PROBE_TEMPLATE
  if (prompt.includes('EDITOR')) return EDITOR_TEMPLATE
  const image = prompt.match(/IMAGE asset=([0-9a-f-]{36}) image=([0-9a-f-]{36})/)
  if (image) return imageTemplate(image[1]!, image[2]!)
  return TEMPLATE_ARGS
}

type MessageContent = string | Array<{ type?: string, text?: string }>

function lastUserText(messages: Array<{ role: string, content?: MessageContent }> = []): string {
  const last = [...messages].reverse().find(m => m.role === 'user')
  if (!last?.content) return ''
  return typeof last.content === 'string' ? last.content : last.content.map(p => p.text ?? '').join(' ')
}

interface ChatRequest {
  messages?: Array<{ role: string, content?: MessageContent }>
  tools?: Array<{ function?: { name?: string } }>
}

function readJson(req: IncomingMessage): Promise<ChatRequest> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      }
      catch (error) {
        reject(error)
      }
    })
  })
}

function sse(res: ServerResponse, chunks: unknown[]) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
  for (const chunk of chunks) res.write(`data: ${JSON.stringify(chunk)}\n\n`)
  res.end('data: [DONE]\n\n')
}

function chunk(delta: Record<string, unknown>, finishReason: string | null = null) {
  return {
    id: 'chatcmpl-mock',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: MOCK_MODEL_ID,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
    ...(finishReason ? { usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } } : {}),
  }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'GET' && req.url?.startsWith('/v1/models')) {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ object: 'list', data: [{ id: MOCK_MODEL_ID, object: 'model' }] }))
    return
  }

  if (req.method === 'POST' && req.url?.startsWith('/v1/chat/completions')) {
    const body = await readJson(req)
    const canUpdate = body.tools?.some(t => t.function?.name === 'update_template')
    const hasToolResult = body.messages?.some(m => m.role === 'tool')

    if (canUpdate && !hasToolResult) {
      sse(res, [
        chunk({
          role: 'assistant',
          tool_calls: [{
            index: 0,
            id: 'call_mock_1',
            type: 'function',
            function: { name: 'update_template', arguments: JSON.stringify(templateFor(lastUserText(body.messages))) },
          }],
        }),
        chunk({}, 'tool_calls'),
      ])
      return
    }

    sse(res, [chunk({ role: 'assistant', content: MOCK_REPLY + MOCK_REPLY_MARKDOWN }), chunk({}, 'stop')])
    return
  }

  res.writeHead(404)
  res.end()
}

export function startMockLlm(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      res.writeHead(500)
      res.end()
    })
  })
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)))
}
