import type { StartklarState } from './types';

export const newId = (): string => crypto.randomUUID();
export const nowIso = (): string => new Date().toISOString();

/** The device id is created once with the first state and then never changes. */
export function ensureDeviceId(state: Pick<StartklarState, 'deviceId'> | null): string {
  return state?.deviceId || newId();
}
