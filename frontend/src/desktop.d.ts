/** The desktop shell (Electron) exposes this bridge; browsers leave it undefined. */
export {};

declare global {
  interface Window {
    smartstudyDesktop?: {
      status: () => Promise<{
        version: string;
        packaged: boolean;
        secureStorage: boolean;
        apiKeyConfigured: boolean;
        dataDir: string;
        logsDir: string;
        port: number;
        firstRun: boolean;
      }>;
      saveApiKey: (key: string) => Promise<{ ok: boolean; error?: string; persisted?: boolean; configured?: boolean }>;
      testApiKey: () => Promise<{ ok: boolean; message: string; model?: string }>;
      clearApiKey: () => Promise<{ ok: boolean; error?: string }>;
      openApiKeySetup: () => Promise<boolean>;
      finishSetup: () => Promise<boolean>;
      openDataFolder: () => Promise<void>;
      openLogsFolder: () => Promise<void>;
      openExternal: (url: string) => Promise<void>;
    };
  }
}
