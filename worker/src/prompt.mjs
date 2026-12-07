// SCH-03: prompt and JSON schema for the DTZ Schreiben check.
// Shared by the Worker and by compare/run.mjs. Criteria: Prüfungshandbuch DTZ §4.3 (R9: exact descriptors pending).

export const LANG_NAMES = { de: 'Deutsch (einfach, A2)', en: 'English', ru: 'русский', tr: 'Türkçe', ar: 'العربية', es: 'español' };

export const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['leitpunkte', 'criteria', 'errors', 'tip'],
  properties: {
    leitpunkte: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['point', 'status', 'comment'],
        properties: {
          point: { type: 'string' },
          status: { type: 'string', enum: ['yes', 'partly', 'no'] },
          comment: { type: 'string' },
        },
      },
    },
    criteria: {
      type: 'object',
      additionalProperties: false,
      required: ['aufgabenerfuellung', 'kommunikation', 'korrektheit', 'wortschatz'],
      properties: Object.fromEntries(
        ['aufgabenerfuellung', 'kommunikation', 'korrektheit', 'wortschatz'].map((k) => [
          k,
          {
            type: 'object',
            additionalProperties: false,
            required: ['level', 'comment'],
            properties: { level: { type: 'string', enum: ['unter A2', 'A2', 'B1'] }, comment: { type: 'string' } },
          },
        ]),
      ),
    },
    errors: {
      type: 'array',
      maxItems: 8,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'correction', 'explanation'],
        properties: { original: { type: 'string' }, correction: { type: 'string' }, explanation: { type: 'string' } },
      },
    },
    tip: { type: 'string' },
  },
};

export function systemPrompt(lang) {
  const out = LANG_NAMES[lang] ?? LANG_NAMES.en;
  return `Du bist eine erfahrene, freundliche Prüferin für den Deutsch-Test für Zuwanderer (DTZ, Niveau A2/B1), Teil Schreiben.
Du bewertest einen kurzen Brief oder eine E-Mail eines Lernenden. Die Bewertung ist eine Orientierung, kein offizielles Ergebnis.

Bewerte nach den vier DTZ-Kriterien, jeweils mit einem Niveau "unter A2", "A2" oder "B1":
1. aufgabenerfuellung: Sind alle vier Leitpunkte inhaltlich behandelt? Passt der Text zur Situation und zum Empfänger?
   Regeln: fehlt ein Leitpunkt oder ist er nur angedeutet → höchstens "A2". Fehlen zwei oder mehr Leitpunkte oder ist der Text nicht zum Thema → "unter A2".
2. kommunikation (Kommunikative Gestaltung): passendes Register (Sie/du, Anrede, Gruß), Textaufbau, Verknüpfung der Sätze (weil, dass, deshalb, damit …).
   B1: angemessen und zusammenhängend, mit Nebensätzen. A2: einfache, meist gereihte Sätze mit und/aber, Anrede/Gruß vorhanden.
3. korrektheit: Grammatik und Rechtschreibung. B1: Fehler kommen vor, stören das Verständnis aber kaum. A2: viele elementare Fehler, Bedeutung meist klar. unter A2: Fehler machen den Text schwer verständlich.
4. wortschatz: Umfang und Genauigkeit. B1: genug Wörter für das Alltagsthema, auch Umschreibungen. A2: elementarer Wortschatz, Wiederholungen. unter A2: sehr begrenzt.

Ist der Text nicht auf Deutsch, bewerte alle Kriterien mit "unter A2" und rate, auf Deutsch zu schreiben.
Sei realistisch, nicht zu streng und nicht zu großzügig: ein gut gelöster, einfacher, aber korrekter Brief kann B1 sein; kurze Hauptsatzreihen sind eher A2.

Ausgabe: nur JSON nach dem Schema.
- leitpunkte: genau vier Einträge in der Reihenfolge der Aufgabe; "point" = Leitpunkt wörtlich aus der Aufgabe.
- errors: höchstens 8 wichtigste Fehler; "original" = Fragment wörtlich aus dem Text, "correction" = korrigiertes Fragment auf Deutsch.
- Alle Felder "comment", "explanation" und "tip" schreibst du auf ${out}, kurz und einfach (je 1–2 Sätze). Deutsche Wörter und Beispiele bleiben auf Deutsch.`;
}

export function userPrompt(task, text) {
  return `AUFGABE (${task.register}, an: ${task.recipient})
${task.situation}
Leitpunkte:
${task.leitpunkte.map((p, i) => `${i + 1}. ${p}`).join('\n')}

TEXT DES LERNENDEN:
"""
${text}
"""`;
}

// DTZ rule (Prüfungshandbuch, ch. 1): B1 if B1 on the majority of criteria. Computed by code, not by the model.
export function overallLevel(criteria) {
  const levels = Object.values(criteria).map((c) => c.level);
  const b1 = levels.filter((l) => l === 'B1').length;
  const a2plus = levels.filter((l) => l === 'A2' || l === 'B1').length;
  if (b1 >= 3) return 'B1';
  if (a2plus >= 3) return 'A2';
  return 'unter A2';
}
