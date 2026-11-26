import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {getDocument, GlobalWorkerOptions} from "pdfjs-dist";
import {importDraft, isChordRow} from "./import-chart.js";

GlobalWorkerOptions.workerSrc = workerUrl;

function formatPage(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str?.trim() || !item.transform) continue;
    const [, , , height, x, y] = item.transform;
    const tolerance = Math.max(1, Math.abs(height) * .2);
    let row = rows.find(row => Math.abs(row.y-y)<tolerance);
    if (!row) { row={y,items:[]}; rows.push(row); }
    row.items.push({x,width:item.width,text:item.str});
  }
  if (!rows.length) return "";
  const glyphs = rows.flatMap(row => row.items).filter(item => item.width>0 && item.text.trim());
  if (!glyphs.length) return "";
  const left = Math.min(...glyphs.map(item => item.x));
  const widths = glyphs.map(item => item.width / item.text.length).sort((a,b)=>a-b);
  const unit = Math.max(1,widths[Math.floor((widths.length-1)/3)]);
  return rows.sort((a,b)=>b.y-a.y).map(row => {
    let line="", right=left;
    for (const item of row.items.sort((a,b)=>a.x-b.x)) {
      const columns=Math.max(0, Math.min(120, Math.round((item.x-right)/unit)));
      let text = item.text;
      if (isChordRow(text)) {
        const gaps = [...text.matchAll(/\S[ \t]+(?=\S)/g)].length;
        const extra = Math.max(0, Math.min(120, Math.round(item.width/unit)-text.length));
        if (extra && gaps) {
          let gapIndex=0;
          text=text.replace(/(\S)([ \t]+)(?=\S)/g, (_, last, space) =>
            last + space + " ".repeat(Math.floor(extra/gaps) + (gapIndex++ < extra%gaps ? 1 : 0)));
        }
      }
      line += " ".repeat(columns) + text;
      right=item.x+item.width;
    }
    return line;
  }).join("\n");
}

export async function pdfDraft(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error("Choose a PDF under 15 MB.");
  const task = getDocument({data:new Uint8Array(await file.arrayBuffer()), isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 40) throw new Error("Choose a PDF with 40 pages or fewer.");
    const pages = [];
    for (let i=1; i<=pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      pages.push(formatPage((await page.getTextContent()).items));
    }
    const text = pages.join("\n\n");
    if (!text.trim()) throw new Error("This PDF has no selectable text. Scanned charts and sheet-music images need a text transcription first.");
    return importDraft(text);
  } finally {
    await task.destroy();
  }
}


