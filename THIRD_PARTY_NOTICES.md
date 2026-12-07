# Third-party notices

## Büffel

Files in `app/src/styles/buffel/` and `app/public/buffel/` are taken from the Büffel project (https://github.com/hatnerz/project-deutsch, commit `4dc3f91`): the **design-token structure** (radii, shadows, typography scale, spacing rhythm) and the **buffalo mascot** (shown only next to the link to Büffel). Colours are our own. The Flinki fox mascot is our own work under the repository's MIT license and is not part of these files.

They are licensed under the **PolyForm Noncommercial License 1.0.0**: https://polyformproject.org/licenses/noncommercial/1.0.0

Required Notice: Copyright (c) 2026 Vladyslav Tsvyk

The MIT license in `LICENSE` does not apply to these files. While they are part of this project, it may only be used for noncommercial purposes.

Anyone who receives a copy of these files from us must also receive the license text or URL above and the Required Notice line (full text: `app/public/buffel/LICENSE-buffel.txt`). Commercial use needs separate permission from the author.

## Fonts

Nunito and Noto Sans Arabic (SIL Open Font License 1.1), bundled via `@fontsource`.

## Hören audio (Piper voices)

Audio files in `app/public/audio/hoeren/` are synthesized from our own transcripts with Piper (https://github.com/OHF-Voice/piper1-gpl, used only as a tool at generation time; it is not shipped) and the German voices `de_DE-thorsten-medium` and `de_DE-kerstin-low` by Thorsten Müller (Thorsten-Voice, https://www.thorsten-voice.de), published under CC0 1.0. The third voice is Thorsten with a changed pitch and speed. Voice licenses must be re-checked on the Piper voices page before each new release of audio.

## Hören audio (Google Cloud Text-to-Speech)

Since 2026-12-07 new Hören audio is synthesized ahead of time with Google Cloud Text-to-Speech (German voices) from our own transcripts, under the Google Cloud terms of service (generated audio may be used in our application). Piper (above) remains the offline fallback. Background sounds (`app/audio-assets/ambience/`) are listed here with author and licence once added; only CC0 and CC-BY material is used.
