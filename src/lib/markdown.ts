function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function inline(s: string) {
  let t = escapeHtml(s);
  // links [text](url)
  t = t.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer" class="text-primary hover:underline">$1</a>',
  );
  // bold, italic, code
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  t = t.replace(/`([^`]+)`/g, '<code class="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.85em]">$1</code>');
  return t;
}

/** Minimal but capable Markdown → HTML for the notes preview. */
export function mdToHtml(md: string): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      out.push("</ol>");
      inOl = false;
    }
  };

  while (i < lines.length) {
    const line = lines[i];

    // fenced code block ```lang? ... ```
    const fence = line.match(/^\s*```(\w+)?\s*$/);
    if (fence) {
      closeLists();
      const lang = fence[1] ?? "";
      i++;
      const buf: string[] = [];
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++; // skip closing fence (or EOF)
      const code = escapeHtml(buf.join("\n"));
      out.push(
        `<pre class="my-3 overflow-x-auto rounded-md border border-border bg-surface-muted/60 p-3 text-[12.5px] leading-relaxed"><code data-lang="${lang}" class="font-mono text-foreground/90">${code}</code></pre>`,
      );
      continue;
    }

    // table
    if (
      /^\s*\|.*\|\s*$/.test(line) &&
      i + 1 < lines.length &&
      /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])
    ) {
      closeLists();
      const header = line.split("|").slice(1, -1).map((c) => c.trim());
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        bodyRows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
        i++;
      }
      out.push(
        '<div class="my-3 overflow-x-auto"><table class="w-full border-collapse text-sm"><thead><tr>' +
          header
            .map(
              (h) =>
                `<th class="border-b border-border px-3 py-1.5 text-left font-semibold">${inline(h)}</th>`,
            )
            .join("") +
          "</tr></thead><tbody>" +
          bodyRows
            .map(
              (r) =>
                "<tr>" +
                r
                  .map(
                    (c) =>
                      `<td class="border-b border-border/60 px-3 py-1.5 text-muted-foreground">${inline(c)}</td>`,
                  )
                  .join("") +
                "</tr>",
            )
            .join("") +
          "</tbody></table></div>",
      );
      continue;
    }

    // headings
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeLists();
      const lvl = h[1].length;
      const sizes = ["text-xl", "text-lg", "text-base", "text-sm"][lvl - 1];
      out.push(`<h${lvl} class="mt-4 mb-2 font-semibold ${sizes}">${inline(h[2])}</h${lvl}>`);
      i++;
      continue;
    }

    // blockquote
    if (/^>\s?/.test(line)) {
      closeLists();
      out.push(
        `<blockquote class="my-2 border-l-2 border-primary/50 pl-3 italic text-muted-foreground">${inline(line.replace(/^>\s?/, ""))}</blockquote>`,
      );
      i++;
      continue;
    }

    // hr
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      closeLists();
      out.push('<hr class="my-4 border-border" />');
      i++;
      continue;
    }

    // task list
    const task = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (task) {
      if (!inUl) {
        closeLists();
        out.push('<ul class="my-2 space-y-1">');
        inUl = true;
      }
      const checked = task[1].toLowerCase() === "x";
      out.push(
        `<li class="flex items-center gap-2 list-none"><span class="grid h-4 w-4 place-items-center rounded border ${checked ? "border-primary bg-primary text-primary-foreground" : "border-border"}">${checked ? "✓" : ""}</span><span class="${checked ? "line-through text-muted-foreground" : ""}">${inline(task[2])}</span></li>`,
      );
      i++;
      continue;
    }

    // unordered list
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    if (ul) {
      if (!inUl) {
        closeLists();
        out.push('<ul class="my-2 ml-5 list-disc space-y-1 marker:text-muted-foreground">');
        inUl = true;
      }
      out.push(`<li>${inline(ul[1])}</li>`);
      i++;
      continue;
    }

    // ordered list
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ol) {
      if (!inOl) {
        closeLists();
        out.push('<ol class="my-2 ml-5 list-decimal space-y-1 marker:text-muted-foreground">');
        inOl = true;
      }
      out.push(`<li>${inline(ol[1])}</li>`);
      i++;
      continue;
    }

    // blank
    if (line.trim() === "") {
      closeLists();
      i++;
      continue;
    }

    // paragraph
    closeLists();
    out.push(`<p class="my-2 leading-relaxed">${inline(line)}</p>`);
    i++;
  }
  closeLists();
  return out.join("\n");
}
