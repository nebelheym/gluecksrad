export interface Env {
  DB: D1Database;
  RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  JOIN_RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  LOGIN_RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  GROUP_CREATE_CODE?: string;
  ALLOWED_ORIGINS: string;
  MAX_MEMBERS?: string;
  MAX_GROUPS?: string;
  STUDENT_TTL_DAYS?: string;
  GROUP_TTL_DAYS?: string;
  HARD_END?: string;
}
