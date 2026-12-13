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

interface ChatRequest {
  messages?: Array<{ role: string }>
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
            function: { name: 'update_template', arguments: JSON.stringify(TEMPLATE_ARGS) },
          }],
        }),
        chunk({}, 'tool_calls'),
      ])
      return
    }

    sse(res, [chunk({ role: 'assistant', content: MOCK_REPLY }), chunk({}, 'stop')])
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
