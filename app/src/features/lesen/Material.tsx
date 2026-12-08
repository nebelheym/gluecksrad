import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Gloss } from '../../components/Gloss';
import type { Material as MaterialData } from '../../content/lesen';

interface Props {
  material: MaterialData;
  /** gap number in the letter -> number of the item on the exam sheet */
  gapNumbers: Record<number, number>;
  /** Teil 3: only this text is highlighted */
  highlight?: string;
}

/** The text material of one part. German, direction fixed, no horizontal scroll on a phone (LH-02). */
export function Material({ material: m, gapNumbers }: Props) {
  const { t } = useTranslation();
  const box = 'rounded-card bg-surface p-4 shadow-card';
  return (
    <div lang="de" dir="ltr" className="flex flex-col gap-3 text-start text-lead">
      {m.kind === 'wegweiser' && (
        <section className={box}>
          <h3 className="mb-2 text-heading font-extrabold">{m.title}</h3>
          <dl className="flex flex-col gap-2">
            {m.rows.map((r) => (
              <div key={r.label} className="rounded-button bg-bg p-2">
                <dt className="font-extrabold text-accent">{r.label}</dt>
                <dd>
                  <Gloss text={r.text} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {m.kind === 'anzeigen' && (
        <section className="flex flex-col gap-2">
          <h3 className="text-heading font-extrabold">{m.title}</h3>
          {m.ads.map((a) => (
            <article key={a.id} className={`${box} flex gap-3`}>
              <span
                title={t('lesen.ad')}
                className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-extrabold text-white"
              >
                {a.id}
              </span>
              <div>
                <h4 className="font-extrabold">{a.title}</h4>
                <p>
                  <Gloss text={a.text} />
                </p>
              </div>
            </article>
          ))}
        </section>
      )}
      {m.kind === 'texte' &&
        m.texts.map((x) => (
          <article key={x.id} className={box}>
            <h3 className="mb-2 font-extrabold">
              <span className="me-2 rounded-full bg-accent px-2 text-white">{x.id}</span>
              {x.title}
            </h3>
            {x.body.split('\n').map((p) => (
              <p key={p} className="mb-2 last:mb-0">
                <Gloss text={p} />
              </p>
            ))}
          </article>
        ))}
      {m.kind === 'broschuere' && (
        <section className={box}>
          <h3 className="mb-2 text-heading font-extrabold">{m.title}</h3>
          {m.paragraphs.map((p) => (
            <p key={p} className="mb-2 last:mb-0">
              <Gloss text={p} />
            </p>
          ))}
        </section>
      )}
      {m.kind === 'brief' && (
        <section className={box}>
          {m.paragraphs.map((p) => (
            <p key={p} className="mb-3 whitespace-pre-line last:mb-0">
              {segments(p).map(({ key, part }) => {
                const g = /^\{(\d+)\}$/.exec(part);
                if (!g) return <Fragment key={key}>{part}</Fragment>;
                const n = gapNumbers[Number(g[1])];
                return (
                  <span
                    key={key}
                    title={t('lesen.gap', { n })}
                    className="mx-0.5 rounded-button bg-accent-soft px-2 font-extrabold text-accent"
                  >
                    {n}
                  </span>
                );
              })}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

/** Splits a letter paragraph at `{n}` gaps; the key is the character offset of the piece. */
function segments(p: string): { key: number; part: string }[] {
  let offset = 0;
  return p.split(/(\{\d+\})/).map((part) => {
    const seg = { key: offset, part };
    offset += part.length;
    return seg;
  });
}
