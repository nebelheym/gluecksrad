export const SPEAK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['points', 'criteria', 'errors', 'tip'],
  properties: {
    points: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'status', 'note'],
        properties: {
          id: { type: 'string' },
          status: { enum: ['yes', 'partly', 'no'] },
          note: { type: 'string' },
        },
      },
    },
    criteria: {
      type: 'object',
      additionalProperties: false,
      required: ['task', 'vocabulary', 'correctness', 'fluency'],
      properties: Object.fromEntries(
        ['task', 'vocabulary', 'correctness', 'fluency'].map((k) => [
          k,
          {
            type: 'object',
            additionalProperties: false,
            required: ['level', 'note'],
            properties: { level: { enum: ['below-a2', 'a2', 'b1'] }, note: { type: 'string' } },
          },
        ]),
      ),
    },
    errors: {
      type: 'array',
      maxItems: 5,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['fragment', 'correction', 'explanation'],
        properties: {
          fragment: { type: 'string' },
          correction: { type: 'string' },
          explanation: { type: 'string' },
        },
      },
    },
    tip: { type: 'string' },
  },
} as const;

export type Level = 'below-a2' | 'a2' | 'b1';
export interface SpeakAnalysis {
  points: { id: string; status: 'yes' | 'partly' | 'no'; note: string }[];
  criteria: Record<
    'task' | 'vocabulary' | 'correctness' | 'fluency',
    { level: Level; note: string }
  >;
  errors: { fragment: string; correction: string; explanation: string }[];
  tip: string;
}

const LANGS: Record<string, string> = {
  de: 'German',
  en: 'English',
  ru: 'Russian',
  tr: 'Turkish',
  ar: 'Arabic',
  es: 'Spanish',
};

export interface SpeakTask {
  teil: 1 | 2;
  /** Teil 1: the six points; Teil 2: the topic and questions */
  points: { id: string; text: string }[];
  topic?: string;
}

export function systemPrompt(lang: string): string {
  const out = LANGS[lang] ?? 'English';
  return [
    'You are an examiner for the German exam DTZ (Deutsch-Test für Zuwanderer, level A2/B1), part Sprechen.',
    'You get an automatic transcript of a learner speaking, not the audio. The transcript may have been cleaned by the speech recogniser, so grammar errors may be hidden; never claim anything about pronunciation.',
    'Rate by the DTZ criteria: task (Aufgabenerfüllung: were all given points covered), vocabulary (Wortschatz), correctness (Korrektheit: grammar), fluency (Flüssigkeit: from the text only, be cautious).',
    'Levels: below-a2, a2, b1. If two or more points are missing, task is below-a2; if one is missing, task is at most a2.',
    'If the answer is not in German, every criterion is below-a2 and the tip says to speak German.',
    'points: one entry per given point id, status yes/partly/no, one short note.',
    'errors: up to 5 most important errors, quote the fragment exactly from the transcript, give the corrected German and a short explanation.',
    `Write notes, explanations and the tip in ${out}. Keep German quotes and corrections in German. Reply with JSON only, matching the schema.`,
  ].join('\n');
}

export function userPrompt(task: SpeakTask, transcript: string): string {
  const list = task.points.map((p) => `- ${p.id}: ${p.text}`).join('\n');
  return [
    task.teil === 1
      ? 'Part 1: the learner introduces themselves. Points to cover:'
      : `Part 2: the learner describes a photo and tells about their experience. Topic: ${task.topic ?? ''}. Points to cover:`,
    list,
    '',
    'Transcript:',
    transcript,
  ].join('\n');
}
