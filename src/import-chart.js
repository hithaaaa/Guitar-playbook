const chord = /^[A-G](?:[#b♯♭])?(?:maj|min|m|dim|aug|sus|add|dom|M|ø|°|[+\-0-9()#b])*(?:\/[A-G][#b♯♭]?)?$/;
const section = /^(?:intro|verse|pre[- ]?chorus|chorus|bridge|interlude|solo|outro|instrumental|refrain)(?:\s+\d+)?$/i;
const tokens = line => [...line.matchAll(/[^\s|:]+/g)].filter(match => !/^(?:x\d+|\d+x)$/i.test(match[0]));
export const isChordRow = line => {
  const notes = tokens(line);
  return notes.length > 0 && notes.every(token => chord.test(token[0]));
};

export function chartFromText(text) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g," ").split("\n").map(line =>
    line.replace(/\t/g, "    ").trimEnd()
  );
  const result = [];
  let tab = false;
  for (let i=0; i<lines.length; i++) {
    const line = lines[i];
    const next = lines[i+1];
    const label = line.trim().replace(/^\[|\]$/g, "");
    const tabLine = /^\s*([A-Ga-g][#b]?)?\|[-\d]/.test(line);
    if (tabLine && !tab) result.push("{start_of_tab}");
    if (!tabLine && tab) result.push("{end_of_tab}");
    tab = tabLine;
    if (tab) { result.push(line); continue; }
    if (section.test(label)) { result.push("{comment: " + label + "}"); continue; }
    if (!isChordRow(line)) { result.push(line); continue; }
    const notes = tokens(line);
    const lyric = next?.trim() && !isChordRow(next) && !section.test(next.trim().replace(/^\[|\]$/g,""))
      && !/^\s*[\[{]/.test(next) && !/^\s*([A-Ga-g][#b]?)?\|/.test(next);
    if (lyric) {
      const words = next.padEnd(notes.at(-1).index + 1);
      let aligned = "", offset = 0;
      for (const note of notes) {
        aligned += words.slice(offset, note.index) + "[" + note[0] + "]";
        offset = note.index;
      }
      result.push(aligned + words.slice(offset));
      i++;
    } else {
      result.push(notes.map(note => "[" + note[0] + "]").join("    "));
    }
  }
  if (tab) result.push("{end_of_tab}");
  return result.join("\n").trim();
}

export function importDraft(text) {
  const capoMatch = text.match(/^\s*(?:capo|capo fret)\s*:?\s*(?:fret\s+)?(1[0-2]|[0-9])(?:\s*(?:st|nd|rd|th))?(?:\s+fret)?\s*$/im);
  const chart = chartFromText(capoMatch ? text.replace(capoMatch[0],"") : text);
  if (!chart || !/[\p{L}\p{N}]/u.test(chart)) throw new Error("No selectable chart text was found.");
  if (chart.length > 100000) throw new Error("The extracted chart is too long. Import a shorter document or page.");
  return {chart, capo:capoMatch ? Number(capoMatch[1]) : undefined};
}

