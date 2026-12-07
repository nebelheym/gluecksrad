export interface Env {
  AI: { run(model: string, input: unknown): Promise<unknown> };
  LIMITS: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  };
  RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  ALLOWED_ORIGINS: string;
  SPEAK_PER_DEVICE?: string;
  SPEAK_TOTAL?: string;
  NEURON_CAP?: string;
  SPEECH_MODEL?: string;
  TEXT_MODEL?: string;
  CHECK_MODEL?: string;
  CHECK_PER_DEVICE?: string;
  CHECK_TOTAL?: string;
}
