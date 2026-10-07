/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "embed" in the single-file build used inside sandboxed viewers. */
  readonly VITE_TARGET?: string
}
