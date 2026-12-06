/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}

declare module '*.glb?url' {
  const url: string;
  export default url;
}

declare module '*.glb?inline' {
  const dataUrl: string;
  export default dataUrl;
}

declare module '*.glb' {
  const url: string;
  export default url;
}

declare module '*.wav?url' {
  const url: string;
  export default url;
}
