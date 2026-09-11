/**
 * A hand-built UML-style sequence diagram renderer: participant headers,
 * vertical lifelines, horizontal message arrows, and bordered alt/else
 * fragments (with nesting) — rendered as real SVG, not ASCII text and not a
 * Mermaid source dump. Deliberately small and specific to this page's two
 * diagrams rather than a general-purpose library: the layout is a single
 * top-to-bottom pass over `rows`, which keeps it easy to verify against the
 * actual contract/service behavior it's describing.
 */

export type SeqParticipant = { id: string; label: string; sub?: string; color?: string };

export type SeqRow =
  | { kind: "message"; from: string; to: string; label: string; sub?: string; dashed?: boolean; color?: string }
  | { kind: "note"; text: string; sub?: string }
  | { kind: "altStart"; label: string }
  | { kind: "altElse"; label: string }
  | { kind: "altEnd" };

const COL_W = 168;
const PAD_X = 84;
const HEADER_H = 52;
const LIFELINE_TOP_GAP = 22;
const ROW_H = 58;
const NOTE_H = 46;
const FRAG_PAD_TOP = 30;
const FRAG_DIVIDER_H = 26;
const FRAG_PAD_BOTTOM = 16;
const FRAG_INSET = 14;

export function SequenceDiagram({ participants, rows }: { participants: SeqParticipant[]; rows: SeqRow[] }) {
  const n = participants.length;
  const width = PAD_X * 2 + COL_W * (n - 1);
  const x = (id: string) => {
    const i = participants.findIndex((p) => p.id === id);
    return PAD_X + i * COL_W;
  };

  const lifelineTop = HEADER_H + LIFELINE_TOP_GAP;

  // Single pass: assign a Y to every row, and record the bounding box of
  // every alt/else fragment (nesting tracked with a stack) so fragment
  // rectangles can be drawn before the messages that sit on top of them.
  type Positioned = { row: SeqRow; y: number; depth: number };
  type Fragment = { label: string; y0: number; y1: number; depth: number; dividers: { y: number; label: string }[] };

  const positioned: Positioned[] = [];
  const fragments: Fragment[] = [];
  const stack: Fragment[] = [];
  let y = lifelineTop + 36;

  for (const row of rows) {
    const depth = stack.length;
    if (row.kind === "altStart") {
      const frag: Fragment = { label: row.label, y0: y, y1: y, depth, dividers: [] };
      stack.push(frag);
      fragments.push(frag);
      positioned.push({ row, y, depth });
      y += FRAG_PAD_TOP;
    } else if (row.kind === "altElse") {
      const frag = stack[stack.length - 1];
      if (frag) frag.dividers.push({ y, label: row.label });
      positioned.push({ row, y, depth });
      y += FRAG_DIVIDER_H;
    } else if (row.kind === "altEnd") {
      const frag = stack.pop();
      y += FRAG_PAD_BOTTOM;
      if (frag) frag.y1 = y;
      positioned.push({ row, y, depth });
      y += 10;
    } else if (row.kind === "note") {
      positioned.push({ row, y, depth });
      y += NOTE_H;
    } else {
      positioned.push({ row, y, depth });
      y += ROW_H;
    }
  }

  const height = y + 24;

  return (
    <div className="w-full overflow-x-auto rounded-card border border-line/70 bg-surface/70 p-4 shadow-card backdrop-blur-sm sm:p-6">
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block w-full min-w-[640px] max-w-4xl">
        <defs>
          <marker id="seq-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="currentColor" />
          </marker>
        </defs>

        {/* Lifelines */}
        {participants.map((p) => (
          <line
            key={p.id}
            x1={x(p.id)}
            y1={lifelineTop}
            x2={x(p.id)}
            y2={height - 14}
            stroke="rgb(var(--color-line-2))"
            strokeWidth={1}
            strokeDasharray="3 4"
          />
        ))}

        {/* Fragment boxes (behind messages) */}
        {fragments.map((f, i) => (
          <g key={i}>
            <rect
              x={FRAG_INSET * f.depth + 8}
              y={f.y0}
              width={width - (FRAG_INSET * f.depth + 8) * 2}
              height={f.y1 - f.y0}
              fill="none"
              stroke="rgb(var(--color-accent))"
              strokeOpacity={0.35}
              strokeWidth={1}
              rx={4}
            />
            <path
              d={`M${FRAG_INSET * f.depth + 8},${f.y0} h58 v12 l-8,8 h-50 Z`}
              fill="rgb(var(--color-accent))"
              fillOpacity={0.16}
              stroke="rgb(var(--color-accent))"
              strokeOpacity={0.5}
              strokeWidth={1}
            />
            <text
              x={FRAG_INSET * f.depth + 14}
              y={f.y0 + 14}
              fontSize={10}
              fontWeight={700}
              letterSpacing={0.5}
              fill="rgb(var(--color-accent))"
            >
              ALT
            </text>
            <text
              x={FRAG_INSET * f.depth + 72}
              y={f.y0 + 14}
              fontSize={10.5}
              letterSpacing={0.3}
              fill="rgb(var(--color-ink-muted))"
            >
              {f.label}
            </text>
            {f.dividers.map((d, di) => (
              <g key={di}>
                <line
                  x1={FRAG_INSET * f.depth + 8}
                  y1={d.y}
                  x2={width - (FRAG_INSET * f.depth + 8)}
                  y2={d.y}
                  stroke="rgb(var(--color-accent))"
                  strokeOpacity={0.35}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <text
                  x={FRAG_INSET * f.depth + 14}
                  y={d.y + 14}
                  fontSize={10}
                  fontWeight={700}
                  letterSpacing={0.5}
                  fill="rgb(var(--color-ink-muted))"
                >
                  ELSE {d.label}
                </text>
              </g>
            ))}
          </g>
        ))}

        {/* Messages / notes */}
        {positioned.map((p, i) => {
          if (p.row.kind === "message") {
            const x1 = x(p.row.from);
            const x2 = x(p.row.to);
            const dir = x2 > x1 ? 1 : -1;
            const color = p.row.color ? p.row.color : "rgb(var(--color-ink-muted))";
            return (
              <g key={i} color={color}>
                <line
                  x1={x1}
                  y1={p.y}
                  x2={x2 - dir * 10}
                  y2={p.y}
                  stroke={color}
                  strokeWidth={1.4}
                  strokeDasharray={p.row.dashed ? "5 4" : undefined}
                  markerEnd="url(#seq-arrow)"
                />
                <text
                  x={(x1 + x2) / 2}
                  y={p.y - 10}
                  textAnchor="middle"
                  fontSize={11.5}
                  fontWeight={600}
                  fill="rgb(var(--color-ink))"
                >
                  {p.row.label}
                </text>
                {p.row.sub && (
                  <text
                    x={(x1 + x2) / 2}
                    y={p.y + 15}
                    textAnchor="middle"
                    fontSize={10}
                    fill="rgb(var(--color-ink-faint))"
                  >
                    {p.row.sub}
                  </text>
                )}
              </g>
            );
          }
          if (p.row.kind === "note") {
            return (
              <g key={i}>
                <rect
                  x={width / 2 - 190}
                  y={p.y - 15}
                  width={380}
                  height={p.row.sub ? 34 : 24}
                  rx={4}
                  fill="rgb(var(--color-surface2))"
                  stroke="rgb(var(--color-line-2))"
                  strokeWidth={1}
                />
                <text x={width / 2} y={p.y} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="rgb(var(--color-ink))">
                  {p.row.text}
                </text>
                {p.row.sub && (
                  <text x={width / 2} y={p.y + 13} textAnchor="middle" fontSize={9.5} fill="rgb(var(--color-ink-faint))">
                    {p.row.sub}
                  </text>
                )}
              </g>
            );
          }
          return null;
        })}

        {/* Participant headers (drawn last, on top of lifeline tops) */}
        {participants.map((p) => (
          <g key={p.id}>
            <rect
              x={x(p.id) - 66}
              y={4}
              width={132}
              height={HEADER_H - 8}
              rx={6}
              fill="rgb(var(--color-surface2))"
              stroke={p.color ?? "rgb(var(--color-line-2))"}
              strokeWidth={1.2}
            />
            <text x={x(p.id)} y={4 + (HEADER_H - 8) / 2 - (p.sub ? 4 : -3)} textAnchor="middle" fontSize={11} fontWeight={700} fill="rgb(var(--color-ink))">
              {p.label}
            </text>
            {p.sub && (
              <text x={x(p.id)} y={4 + (HEADER_H - 8) / 2 + 10} textAnchor="middle" fontSize={8.5} fill="rgb(var(--color-ink-faint))">
                {p.sub}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
