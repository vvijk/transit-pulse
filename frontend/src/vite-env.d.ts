/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional public WebSocket endpoint.
  readonly VITE_WS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
