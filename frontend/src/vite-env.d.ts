/// <reference types="vite/client" />

// Custom env vars exposed to the app at build time. Anything prefixed VITE_
// is inlined by Vite; see .env.example for what to set in production.
interface ImportMetaEnv {
  // WebSocket endpoint for the backend. Defaults to the local dev server when
  // unset (see useVehicles.ts). In production set e.g. wss://your.domain/ws.
  readonly VITE_WS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
