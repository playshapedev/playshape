// Preload script — runs in the renderer process with access to Node.js APIs
// before the web page loads. Used to safely expose native capabilities to the
// renderer via contextBridge.
//
// For now this is intentionally minimal. As IPC channels are added for
// native-only operations (file dialogs, OS keychain, window management),
// they will be exposed here via contextBridge.exposeInMainWorld().

import { contextBridge, ipcRenderer } from 'electron'

// Never expose the bridge to the template preview: it runs AI-written code.
// It is sandboxed into an opaque origin ('null') and served at /preview.
const isUntrustedPage = window.origin === 'null' || window.location.pathname.startsWith('/preview')

if (!isUntrustedPage) contextBridge.exposeInMainWorld('electron', {
  platform: process.platform,
  isDev: process.env.NODE_ENV !== 'production',
  /** Signal to the main process that the Vue app has rendered. */
  appReady: () => ipcRenderer.send('app-ready'),
  /** Open DevTools and inspect the element at the given coordinates. */
  inspectElement: (x: number, y: number) => ipcRenderer.send('inspect-element', x, y),
  /** Show or hide the macOS traffic light buttons. */
  setTrafficLightsVisible: (visible: boolean) => ipcRenderer.send('set-traffic-lights-visible', visible),
  /**
   * Generate a thumbnail for a template using an offscreen BrowserWindow.
   * Returns a base64-encoded JPEG data URL.
   */
  generateThumbnail: (args: {
    url: string
    initPayload: {
      dependencies: Array<{ name: string; url: string; global: string }>
      tools: Array<{ id: string; headHtml: string; setupJs: string }>
      dark: boolean
    }
    updatePayload: {
      type: 'update'
      sfc: string
      data: Record<string, unknown>
      depMappings: Record<string, string>
      nuxtUI?: {
        components: string[]
        icons: Array<{ id: string; collection: string; name: string }>
        optionalChunks?: string[]
      } | null
      slotContent?: unknown
    }
    brandPayload?: {
      css: string
      fontLink?: string
    }
  }) => ipcRenderer.invoke('generate-thumbnail', args) as Promise<string>,
})

// Mark the platform on <html> so CSS can apply platform-specific styles
// (e.g. titlebar inset for macOS hiddenInset title bar).
// This runs before the page renders, avoiding layout shift.
// Guard against null documentElement (can happen if preload runs before DOM is ready).
if (document.documentElement) {
  if (process.platform === 'darwin') {
    document.documentElement.classList.add('electron-mac')
  }
  else if (process.platform === 'win32') {
    document.documentElement.classList.add('electron-win')
  }
  document.documentElement.classList.add('electron')
}
