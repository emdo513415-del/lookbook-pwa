/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly VITE_NOTION_PROXY_URL?: string
  readonly VITE_PRODUCT_METADATA_PROXY_URL?: string
  readonly VITE_GDELT_PROXY_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
