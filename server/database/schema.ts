import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core'

// ─── Projects ────────────────────────────────────────────────────────────────

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').default(''),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Skills ──────────────────────────────────────────────────────────────────
// Something learners should be able to *do* after practicing, scoped to a
// project (e.g. "De-escalate an upset customer"). Activities link to the
// skills they practice via activity_skills.

export const skills = sqliteTable('skills', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Objectives ──────────────────────────────────────────────────────────────
// Measurable performance objectives that break a skill down. `statement` is the
// observable action; `conditions` ("given…") and `criteria` ("to what
// standard") are optional and make the objective measurable.

export const objectives = sqliteTable('objectives', {
  id: text('id').primaryKey(),
  skillId: text('skill_id').notNull().references(() => skills.id, { onDelete: 'cascade' }),
  statement: text('statement').notNull(),
  conditions: text('conditions'),
  criteria: text('criteria'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Courses ─────────────────────────────────────────────────────────────────
// A course groups activities into a deliverable learning experience within a
// project. Each course can optionally reference an interface template that
// provides the navigation wrapper (branding, lesson nav, SCORM/xAPI hooks).

export const courses = sqliteTable('courses', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  templateId: text('template_id').references(() => templates.id, { onDelete: 'set null' }),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Course Sections ─────────────────────────────────────────────────────────
// Sections group activities within a course. Every course has at least one
// section (created automatically). When there is only one section, its title
// is null and the section UI is hidden — activities appear as a flat list.

export const courseSections = sqliteTable('course_sections', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  title: text('title'), // null for the default (only) section
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Activities ──────────────────────────────────────────────────────────────
// Each activity belongs to a course section and is backed by an activity
// template (which provides the Vue component and input field definitions).
// The `data` column stores the filled-in field values for this specific
// activity instance. The `messages` column persists the AI chat history.

export const activities = sqliteTable('activities', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull().references(() => courseSections.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull().references(() => templates.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  description: text('description').default(''),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>(),
  messages: text('messages', { mode: 'json' }).$type<TemplateMessage[]>(),
  sortOrder: integer('sort_order').notNull().default(0),
  // Template version this activity's data conforms to
  dataSchemaVersion: integer('data_schema_version').notNull().default(1),
  // Schema version when chat conversation started (for consistency during editing)
  chatSchemaVersion: integer('chat_schema_version'),
  // Stale context detection for AI chat
  dataLastReadAt: integer('data_last_read_at', { mode: 'timestamp_ms' }),
  dataLastModifiedAt: integer('data_last_modified_at', { mode: 'timestamp_ms' }),
  // Cumulative token usage for chat conversations
  totalPromptTokens: integer('total_prompt_tokens').notNull().default(0),
  totalCompletionTokens: integer('total_completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Activity ↔ Skill (many-to-many) ─────────────────────────────────────────
// Which skills an activity gives learners practice in. Skills and activities
// must belong to the same project (enforced in the API layer).

export const activitySkills = sqliteTable('activity_skills', {
  activityId: text('activity_id').notNull().references(() => activities.id, { onDelete: 'cascade' }),
  skillId: text('skill_id').notNull().references(() => skills.id, { onDelete: 'cascade' }),
  linkedAt: integer('linked_at', { mode: 'timestamp_ms' }).notNull(),
}, table => [
  primaryKey({ columns: [table.activityId, table.skillId] }),
  index('activity_skills_skill_id_idx').on(table.skillId),
])

// ─── Libraries ───────────────────────────────────────────────────────────────
// Top-level knowledge containers. Designers upload source content into
// libraries, which can then be linked to one or more projects.

export const libraries = sqliteTable('libraries', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').default(''),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Documents ───────────────────────────────────────────────────────────────
// Source content within a library — uploaded files, pasted text, or AI-generated.
// The `body` column stores the content (plain text or markdown); original files
// are stored on disk.

export const documents = sqliteTable('documents', {
  id: text('id').primaryKey(),
  libraryId: text('library_id').notNull().references(() => libraries.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  sourceType: text('source_type').notNull(), // 'text', 'pdf', 'docx', 'pptx', 'txt', 'generated'
  sourceFilename: text('source_filename'), // original filename for file uploads
  mimeType: text('mime_type'), // MIME type of the original file
  fileSize: integer('file_size'), // size in bytes
  body: text('body').notNull().default(''), // content (plain text or markdown for generated)
  summary: text('summary'), // AI-generated summary of the document content
  status: text('status').notNull().default('processing'), // 'processing', 'ready', 'error'
  error: text('error'), // error message if extraction failed
  // Chat history for AI-generated documents
  messages: text('messages', { mode: 'json' }).$type<DocumentMessage[]>(),
  // Timestamps for stale context detection (AI-generated documents only)
  contentLastReadAt: integer('content_last_read_at', { mode: 'timestamp_ms' }),
  contentLastModifiedAt: integer('content_last_modified_at', { mode: 'timestamp_ms' }),
  // Cumulative token usage for chat conversations
  totalPromptTokens: integer('total_prompt_tokens').notNull().default(0),
  totalCompletionTokens: integer('total_completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export interface DocumentMessage {
  role: 'user' | 'assistant'
  content: string
  toolInvocations?: Array<{
    toolName: string
    args: Record<string, unknown>
    result?: unknown
  }>
}

// ─── Document Chunks ─────────────────────────────────────────────────────────
// Paragraph-level chunks of document text for embedding and semantic search.

export const documentChunks = sqliteTable('document_chunks', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  libraryId: text('library_id').notNull().references(() => libraries.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  chunkIndex: integer('chunk_index').notNull(),
  // Embedding vector stored as JSON array of floats.
  // On desktop, also indexed in sqlite-vec virtual table for KNN search.
  embedding: text('embedding', { mode: 'json' }).$type<number[]>(),
})

// ─── Project ↔ Library (many-to-many) ────────────────────────────────────────
// Links libraries to projects so the activity generation pipeline knows which
// knowledge to pull context from.

export const projectLibraries = sqliteTable('project_libraries', {
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  libraryId: text('library_id').notNull().references(() => libraries.id, { onDelete: 'cascade' }),
  linkedAt: integer('linked_at', { mode: 'timestamp_ms' }).notNull(),
}, table => [
  primaryKey({ columns: [table.projectId, table.libraryId] }),
])

// ─── AI Providers ────────────────────────────────────────────────────────────
// Configured AI providers. Each provider type (Ollama, OpenAI, Fireworks, etc.)
// has one entry storing the API key and base URL. Models are stored separately
// in aiModels table, allowing multiple models per provider with one API key.

/** Canonical list of supported AI provider types. Add new providers here. */
export const AI_PROVIDER_TYPES = ['ollama', 'lmstudio', 'openai', 'anthropic', 'fireworks', 'replicate', 'fal', 'together'] as const
export type AIProviderType = (typeof AI_PROVIDER_TYPES)[number]

export const aiProviders = sqliteTable('ai_providers', {
  id: text('id').primaryKey(),
  type: text('type').$type<AIProviderType>().notNull().unique(), // one row per provider type
  name: text('name').notNull(), // user-given label, e.g. "My Fireworks Account"
  baseUrl: text('base_url'), // for local providers; null uses provider default
  apiKey: text('api_key'), // for cloud providers; TODO: migrate to secure storage
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── AI Models ───────────────────────────────────────────────────────────────
// Enabled models under each provider. Each model has a purpose (text or image)
// and one model per purpose can be marked active for generation.

/** Model purpose - text generation (LLM) or image generation */
export const AI_MODEL_PURPOSES = ['text', 'image'] as const
export type AIModelPurpose = (typeof AI_MODEL_PURPOSES)[number]

export const aiModels = sqliteTable('ai_models', {
  id: text('id').primaryKey(),
  providerId: text('provider_id').notNull().references(() => aiProviders.id, { onDelete: 'cascade' }),
  modelId: text('model_id').notNull(), // model identifier, e.g. 'gpt-4o', 'flux-kontext-pro'
  name: text('name').notNull(), // display name, e.g. 'GPT-4o', 'FLUX Kontext Pro'
  purpose: text('purpose').$type<AIModelPurpose>().notNull(), // 'text' or 'image'
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false), // one active per purpose
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Legacy Tables (to be migrated) ──────────────────────────────────────────
// These tables are kept for backwards compatibility during migration.
// TODO: Remove after data migration is complete.

/** @deprecated Use AI_PROVIDER_TYPES instead */
export const LLM_PROVIDER_TYPES = ['ollama', 'lmstudio', 'openai', 'anthropic', 'fireworks'] as const
/** @deprecated Use AIProviderType instead */
export type LLMProviderType = (typeof LLM_PROVIDER_TYPES)[number]

/** @deprecated Use aiProviders and aiModels instead */
export const llmProviders = sqliteTable('llm_providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').$type<LLMProviderType>().notNull(),
  baseUrl: text('base_url'),
  apiKey: text('api_key'),
  model: text('model').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/** @deprecated Use AI_PROVIDER_TYPES instead */
export const IMAGE_PROVIDER_TYPES = ['openai', 'replicate', 'fal', 'fireworks'] as const
/** @deprecated Use AIProviderType instead */
export type ImageProviderType = (typeof IMAGE_PROVIDER_TYPES)[number]

/** @deprecated Use aiProviders and aiModels instead */
export const imageProviders = sqliteTable('image_providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').$type<ImageProviderType>().notNull(),
  apiKey: text('api_key'),
  model: text('model').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Templates ───────────────────────────────────────────────────────────────
// Reusable blueprints created through AI-assisted conversation.
// Two kinds:
//   - 'activity': a practice activity (quiz, branching scenario, role-play, etc.)
//   - 'interface': a course navigation wrapper (branding, lesson nav, SCORM/xAPI)
//
// Each template has an input schema (defining form fields for parameterization)
// and a Vue 3 SFC component. Interface templates include a <slot name="activity">
// where activity content is rendered.

/** Canonical list of template kinds. */
export const TEMPLATE_KINDS = ['activity', 'interface'] as const
export type TemplateKind = (typeof TEMPLATE_KINDS)[number]

/** Whether a template is user-created or a built-in default. */
export const TEMPLATE_SOURCES = ['user', 'default'] as const
export type TemplateSource = (typeof TEMPLATE_SOURCES)[number]

export const templates = sqliteTable('templates', {
  id: text('id').primaryKey(),
  kind: text('kind').$type<TemplateKind>().notNull().default('activity'),
  // Whether this template was created by the user or ships as a built-in default.
  // Default templates are immutable — users duplicate them to customize.
  source: text('source').$type<TemplateSource>().notNull().default('user'),
  // Slug identifying which bundled default this template corresponds to (e.g. 'branching-scenario').
  // Null for user-created templates.
  sourceSlug: text('source_slug'),
  name: text('name').notNull(),
  description: text('description').default(''),
  // JSON array of field definitions — supports nested array fields for structured lists
  inputSchema: text('input_schema', { mode: 'json' }).$type<TemplateField[]>(),
  // Vue 3 SFC source code as a string
  component: text('component'),
  // Realistic example data matching the input schema, used for previewing the template
  sampleData: text('sample_data', { mode: 'json' }).$type<Record<string, unknown>>(),
  // External CDN dependencies loaded in the preview iframe
  dependencies: text('dependencies', { mode: 'json' }).$type<TemplateDependency[]>(),
  // Activity tools provided by the host application (e.g. "code-editor")
  tools: text('tools', { mode: 'json' }).$type<string[]>(),
  // Current schema version — increments when inputSchema changes structurally
  schemaVersion: integer('schema_version').notNull().default(1),
  // Chat conversation history for resuming AI-assisted editing
  messages: text('messages', { mode: 'json' }).$type<TemplateMessage[]>(),
  // Base64-encoded PNG thumbnail captured from an offscreen Electron BrowserWindow
  thumbnail: text('thumbnail'),
  status: text('status').notNull().default('draft'), // 'draft' | 'published'
  // Timestamps for stale context detection — prevents LLM from patching with outdated context
  componentLastReadAt: integer('component_last_read_at', { mode: 'timestamp_ms' }),
  componentLastModifiedAt: integer('component_last_modified_at', { mode: 'timestamp_ms' }),
  // Cumulative token usage for chat conversations
  totalPromptTokens: integer('total_prompt_tokens').notNull().default(0),
  totalCompletionTokens: integer('total_completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Template Versions ───────────────────────────────────────────────────────
// Complete snapshots of each template version. When the inputSchema changes,
// a new version is created. Activities reference a specific version so they
// can continue working even as the template evolves.

export const templateVersions = sqliteTable('template_versions', {
  id: text('id').primaryKey(),
  templateId: text('template_id').notNull().references(() => templates.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  inputSchema: text('input_schema', { mode: 'json' }).$type<TemplateField[]>(),
  component: text('component'),
  sampleData: text('sample_data', { mode: 'json' }).$type<Record<string, unknown>>(),
  dependencies: text('dependencies', { mode: 'json' }).$type<TemplateDependency[]>(),
  tools: text('tools', { mode: 'json' }).$type<string[]>(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Template Migrations ─────────────────────────────────────────────────────
// JavaScript functions that transform activity data from one schema version to
// another. Each migration is a function body that receives `data` and returns
// the transformed data. Executed in an isolated-vm sandbox for safety.

export const templateMigrations = sqliteTable('template_migrations', {
  id: text('id').primaryKey(),
  templateId: text('template_id').notNull().references(() => templates.id, { onDelete: 'cascade' }),
  fromVersion: integer('from_version').notNull(),
  toVersion: integer('to_version').notNull(),
  migrationFn: text('migration_fn').notNull(), // JS function body
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Template Pending Changes ────────────────────────────────────────────────
// Temporary storage for schema changes that require user confirmation before
// committing. When update_template detects a breaking schema change and there
// are existing activities, the changes are stored here until the user decides
// whether to migrate existing activities or leave them on the old version.

export const templatePendingChanges = sqliteTable('template_pending_changes', {
  id: text('id').primaryKey(),
  templateId: text('template_id').notNull().references(() => templates.id, { onDelete: 'cascade' }),
  inputSchema: text('input_schema', { mode: 'json' }).$type<TemplateField[]>(),
  component: text('component'),
  sampleData: text('sample_data', { mode: 'json' }).$type<Record<string, unknown>>(),
  dependencies: text('dependencies', { mode: 'json' }).$type<TemplateDependency[]>(),
  tools: text('tools', { mode: 'json' }).$type<string[]>(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Template Types (used by JSON columns) ───────────────────────────────────

export interface TemplateDependency {
  name: string // package name, e.g. "chart.js"
  url: string // CDN URL, e.g. "https://cdn.jsdelivr.net/npm/chart.js"
  global: string // global variable name, e.g. "Chart"
}

export interface TemplateField {
  id: string
  type: 'text' | 'textarea' | 'dropdown' | 'checkbox' | 'number' | 'color' | 'array' | 'image' | 'video'
  label: string
  required?: boolean
  placeholder?: string
  options?: string[] // for dropdown
  default?: unknown
  min?: number // for number
  max?: number // for number
  fields?: TemplateField[] // sub-fields for array type
}

// Value structure stored in activity.data for image fields
export interface ImageFieldValue {
  assetId: string
  imageId: string
}

// Value structure stored in activity.data for video fields
export interface VideoFieldValue {
  source: 'youtube' | 'vimeo' | 'upload'
  url: string // embed URL for youtube/vimeo, file URL for uploads
  assetId?: string // only for uploads
  videoId?: string // only for uploads
}

export interface TemplateMessage {
  role: 'user' | 'assistant'
  content: string
  toolInvocations?: Array<{
    toolName: string
    args: Record<string, unknown>
    result?: unknown
  }>
}

// ─── Brands ──────────────────────────────────────────────────────────────────
// Reusable brand profiles that define the visual identity injected into
// activity and interface template previews. Each brand specifies colors,
// typography, and shape tokens that override the default design tokens.

export const brands = sqliteTable('brands', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  primaryColor: text('primary_color').notNull().default('#7458f5'),
  neutralColor: text('neutral_color').notNull().default('#64748b'),
  accentColor: text('accent_color').notNull().default('#3b82f6'),
  fontFamily: text('font_family').notNull().default('Poppins'),
  fontSource: text('font_source').$type<'google' | 'system'>().notNull().default('google'),
  baseFontSize: integer('base_font_size').notNull().default(16),
  typeScaleRatio: text('type_scale_ratio').notNull().default('1.25'),
  borderRadius: text('border_radius').notNull().default('0.325'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Assets ──────────────────────────────────────────────────────────────────
// User-uploaded or AI-generated media files. Currently supports images, with
// audio planned for future. Files are stored on disk; this table stores metadata
// and the relative path to the file.

/** Canonical list of asset types. Add new types here as they are supported. */
export const ASSET_TYPES = ['image', 'video', 'audio'] as const
export type AssetType = (typeof ASSET_TYPES)[number]

export const assets = sqliteTable('assets', {
  id: text('id').primaryKey(),
  projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }), // nullable for global assets
  type: text('type').$type<AssetType>().notNull().default('image'),
  name: text('name').notNull(),
  messages: text('messages', { mode: 'json' }).$type<AssetMessage[]>().default([]),
  // Cumulative token usage for chat conversations
  totalPromptTokens: integer('total_prompt_tokens').notNull().default(0),
  totalCompletionTokens: integer('total_completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// Individual images within an asset (supports multiple generations per chat)
export const assetImages = sqliteTable('asset_images', {
  id: text('id').primaryKey(),
  assetId: text('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  prompt: text('prompt'), // generation prompt
  storagePath: text('storage_path').notNull(), // relative path within assets directory
  mimeType: text('mime_type'),
  width: integer('width'),
  height: integer('height'),
  fileSize: integer('file_size'), // bytes
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// Individual videos within an asset (uploaded or external URLs)
export const assetVideos = sqliteTable('asset_videos', {
  id: text('id').primaryKey(),
  assetId: text('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  source: text('source').$type<'youtube' | 'vimeo' | 'upload'>().notNull(),
  url: text('url'), // YouTube/Vimeo URL or null for uploads
  storagePath: text('storage_path'), // relative path for uploaded videos
  thumbnailPath: text('thumbnail_path'), // extracted or fetched thumbnail
  mimeType: text('mime_type'), // for uploads
  width: integer('width'),
  height: integer('height'),
  duration: integer('duration'), // seconds
  fileSize: integer('file_size'), // bytes
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export interface AssetMessage {
  role: 'user' | 'assistant'
  content: string
  toolInvocations?: Array<{
    toolName: string
    args: Record<string, unknown>
    result?: unknown
  }>
}

// ─── Chat Attachments ────────────────────────────────────────────────────────
// User-uploaded images attached to chat messages. Stored on disk with metadata
// in this table. Can belong to either an asset or template chat.

export const chatAttachments = sqliteTable('chat_attachments', {
  id: text('id').primaryKey(),
  assetId: text('asset_id').references(() => assets.id, { onDelete: 'cascade' }),
  templateId: text('template_id').references(() => templates.id, { onDelete: 'cascade' }),
  messageId: text('message_id').notNull(), // Links to UIMessage.id in the chat
  storagePath: text('storage_path').notNull(), // relative path within attachments directory
  mimeType: text('mime_type').notNull(), // typically 'image/webp' after processing
  filename: text('filename'), // original filename if available
  width: integer('width'),
  height: integer('height'),
  fileSize: integer('file_size'), // bytes
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Chat Todos ──────────────────────────────────────────────────────────────
// AI assistant task tracking for multi-step work. Each chat context (template,
// activity, asset, document) can have its own todo list. The AI writes/updates
// todos as it works, and reads them to resume work across sessions.

/** Entity types that have chat conversations with todo tracking */
export const CHAT_TODO_CONTEXT_TYPES = ['template', 'activity', 'asset', 'document'] as const
export type ChatTodoContextType = (typeof CHAT_TODO_CONTEXT_TYPES)[number]

/** Todo item status */
export const CHAT_TODO_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const
export type ChatTodoStatus = (typeof CHAT_TODO_STATUSES)[number]

/** Todo item priority */
export const CHAT_TODO_PRIORITIES = ['high', 'medium', 'low'] as const
export type ChatTodoPriority = (typeof CHAT_TODO_PRIORITIES)[number]

export const chatTodos = sqliteTable('chat_todos', {
  id: text('id').primaryKey(),
  contextType: text('context_type').$type<ChatTodoContextType>().notNull(),
  contextId: text('context_id').notNull(), // FK to templates/activities/assets/documents
  content: text('content').notNull(),
  status: text('status').$type<ChatTodoStatus>().notNull().default('pending'),
  priority: text('priority').$type<ChatTodoPriority>().notNull().default('medium'),
  position: integer('position').notNull().default(0), // sort order within the list
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Token Usage ─────────────────────────────────────────────────────────────
// Tracks token consumption per chat conversation for cost monitoring and
// analytics. Records are created after each LLM call with usage from the
// provider's response.

/** Entity types that have chat conversations */
export const TOKEN_USAGE_ENTITY_TYPES = ['template', 'activity', 'document', 'asset'] as const
export type TokenUsageEntityType = (typeof TOKEN_USAGE_ENTITY_TYPES)[number]

export const tokenUsage = sqliteTable('token_usage', {
  id: text('id').primaryKey(),
  entityType: text('entity_type').$type<TokenUsageEntityType>().notNull(),
  entityId: text('entity_id').notNull(), // FK to templates/activities/documents/assets
  providerId: text('provider_id'), // FK to aiProviders (nullable for legacy data)
  modelId: text('model_id').notNull(), // model identifier string
  promptTokens: integer('prompt_tokens').notNull(),
  completionTokens: integer('completion_tokens').notNull(),
  totalTokens: integer('total_tokens').notNull(),
  wasCompacted: integer('was_compacted', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Settings ────────────────────────────────────────────────────────────────
// Key-value store for app settings. General preferences live here.

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Icon Cache ──────────────────────────────────────────────────────────────
// Caches SVG icon data fetched from Iconify API for offline use and performance.
// Icons are keyed by collection (e.g., 'lucide') and name (e.g., 'check').

export const iconCache = sqliteTable('icon_cache', {
  id: text('id').primaryKey(),
  collection: text('collection').notNull(), // e.g., 'lucide', 'heroicons', 'simple-icons'
  name: text('name').notNull(), // e.g., 'check', 'star', 'github'
  svg: text('svg').notNull(), // raw SVG content
  fetchedAt: integer('fetched_at', { mode: 'timestamp_ms' }).notNull(),
})

// ─── Auth Sessions ───────────────────────────────────────────────────────────
// Login sessions for the optional passcode gate (PLAYSHAPE_AUTH=1, used when
// the app is served to other devices). The cookie holds a random token; only
// its SHA-256 hash is stored here, so a copy of the database can't be used to
// sign in. Sessions are tied to the passcode they were created under
// (passcodeId), so setting a new passcode signs every device out.

export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(), // SHA-256 hex of the session token
  passcodeId: text('passcode_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
})
