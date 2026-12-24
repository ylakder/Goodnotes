/// <reference types="vite/client" />

interface GoodnotesBridge {
  platform: string;
  version: string;
  openPdfDialog?: () => Promise<{
    filePath: string;
    fileName: string;
    data: Uint8Array;
  } | null>;
  readPdfFromPath?: (filePath: string) => Promise<Uint8Array | null>;
  exportPagesToPdf?: () => Promise<{ success: boolean; canceled?: boolean; filePath?: string; error?: string }>;
  onPrepareClose?: (callback: () => void) => () => void;
  reportReady?: () => void;
  confirmClose?: (allowClose: boolean) => void;
  setWindowTheme?: (theme: "light" | "dark") => void;
}

interface Window {
  goodnotes?: GoodnotesBridge;
}
