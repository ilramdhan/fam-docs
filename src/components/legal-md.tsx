import Link from "next/link";
import { Fragment, type ReactNode } from "react";

// ponytail: renders only the markdown subset used in docs/legal/* (headings, paragraphs, flat lists, blockquotes, tables, hr,
// **bold**, *italic*, `code`, [links]). No nested lists / images / raw HTML. All text is rendered as React text (escaped).
const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*([^*\s][^*]*?)\*/g;

function inline(s: string, locale: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, i = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const k = i++;
    if (m[1] !== undefined) out.push(<strong key={k}>{inline(m[1], locale)}</strong>);
    else if (m[2] !== undefined) out.push(<code key={k} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">{m[2]}</code>);
    else if (m[3] !== undefined) {
      const href = m[4] ?? "";
      const doc = /^(PRIVACY|TERMS)(\.id)?\.md$/.exec(href);
      if (doc) out.push(<Link key={k} href={`/${doc[2] ? "id" : "en"}/${(doc[1] ?? "").toLowerCase()}`} className="underline underline-offset-4">{m[3]}</Link>);
      else if (/^https?:\/\/|^mailto:/.test(href)) out.push(<a key={k} href={href} rel="noopener noreferrer" className="underline underline-offset-4">{m[3]}</a>);
      else out.push(m[3]); // relative/unsafe targets: text only
    } else out.push(<em key={k}>{m[5]}</em>);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function LegalMarkdown({ source, locale, slug }: { source: string; locale: string; slug?: (h: string) => string }) {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  const ln = (j: number) => lines[j] ?? "";
  const isBlock = (l: string) => /^(#{1,6} |> |---+$|\s*([-*]|\d+\.) |\|)/.test(l);
  while (i < lines.length) {
    const l = ln(i), k = out.length;
    if (!l.trim()) { i++; continue; }
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,6}) (.*)/.exec(l))) {
      const lvl = (m[1] ?? "").length, n = Math.max(lvl, 2); // markdown H1 preamble is stripped; the page title is the only h1
      const cls = lvl === 2 ? "mt-14 scroll-mt-24 text-2xl font-semibold tracking-tight first:mt-0" : "mt-8 text-lg font-semibold tracking-tight";
      const H = `h${n}` as "h2";
      out.push(<H key={k} id={lvl === 2 && slug ? slug(m[2] ?? "") : undefined} className={cls}>{inline(m[2] ?? "", locale)}</H>); i++;
    } else if (/^---+$/.test(l)) { out.push(<hr key={k} className="my-2 border-transparent" />); i++; }
    else if (l.startsWith(">")) {
      const b: string[] = [];
      while (i < lines.length && ln(i).startsWith(">")) b.push(ln(i++).replace(/^>\s?/, ""));
      out.push(<blockquote key={k} className="rounded-2xl bg-secondary px-5 py-4 text-secondary-foreground">{inline(b.join(" ").trim(), locale)}</blockquote>);
    } else if (l.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && ln(i).startsWith("|")) rows.push(cells(ln(i++)));
      const [head = [], , ...body] = rows;
      out.push(
        <div key={k} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-label={locale === "id" ? "Tabel" : "Table"}>
          <table className="w-full border-collapse text-left text-[0.9375rem]">
            <thead><tr>{head.map((c, j) => <th key={j} scope="col" className="border-b border-border px-3 py-3 font-medium text-muted-foreground first:pl-0">{inline(c, locale)}</th>)}</tr></thead>
            <tbody>{body.map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j} className="border-b border-border/60 px-3 py-3 align-top first:pl-0">{inline(c, locale)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*]|\d+\.) /.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: string[] = [];
      while (i < lines.length && ln(i).trim()) {
        if (/^\s*([-*]|\d+\.) /.test(ln(i))) items.push(ln(i).replace(/^\s*([-*]|\d+\.) /, ""));
        else if (!isBlock(ln(i)) && items.length) items[items.length - 1] += " " + ln(i).trim();
        else break;
        i++;
      }
      const L = ordered ? "ol" : "ul";
      out.push(<L key={k} className={`ml-5 flex flex-col gap-2 marker:text-muted-foreground ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((x, j) => <li key={j}>{inline(x, locale)}</li>)}</L>);
    } else {
      const p: string[] = [];
      while (i < lines.length && ln(i).trim() && !isBlock(ln(i))) p.push(ln(i++).trim());
      if (!p.length) { p.push(ln(i++)); }
      out.push(<p key={k}>{p.map((x, j) => <Fragment key={j}>{j > 0 && " "}{inline(x, locale)}</Fragment>)}</p>);
    }
  }
  return <div className="flex flex-col gap-4 leading-[1.7]">{out}</div>;
}
