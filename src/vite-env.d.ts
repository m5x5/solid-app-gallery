/// <reference types="vite/client" />

declare const __RELEASE__: string;

declare module "*?url" {
  const src: string;
  export default src;
}

declare module "@uvdsl/solid-oidc-client-browser/RefreshWorker?url" {
  const src: string;
  export default src;
}
