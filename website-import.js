import {lookup} from "node:dns/promises";
import {request as httpRequest} from "node:http";
import {request as httpsRequest} from "node:https";
import {isIP} from "node:net";
import ipaddr from "ipaddr.js";
import {load} from "cheerio";
import {importDraft} from "./src/import-chart.js";

const maxBytes = 2 * 1024 * 1024;

export function chartUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw new Error("Enter a complete HTTP or HTTPS link."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) {
    throw new Error("Use a public HTTP or HTTPS page on its standard port.");
  }
  return url;
}

async function readPage(url, signal, redirects = 0) {
  signal.throwIfAborted();
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const records = isIP(hostname) ? [{address:hostname, family:isIP(hostname)}] : await lookup(hostname, {all:true});
  if (!records.length || records.some(({address}) => ipaddr.process(address).range() !== "unicast")) {
    throw new Error("The link must point to a public website.");
  }
  const record = records[0];
  const transport = url.protocol === "https:" ? httpsRequest : httpRequest;
  const result = await new Promise((resolve, reject) => {
    const req = transport(url, {
      signal, agent:false, autoSelectFamily:false,
      lookup:(host, options, callback) => callback(null, record.address, record.family),
      headers:{Accept:"text/html, text/plain", "User-Agent":"Fretbook/1.0"}
    }, res => {
      res.on("error", reject);
      if ([301,302,303,307,308].includes(res.statusCode) && res.headers.location) {
        res.destroy();
        return resolve({redirect:res.headers.location});
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.destroy();
        return reject(new Error("The site returned HTTP " + res.statusCode + ". Try a text-based PDF or paste the chart into the editor."));
      }
      const type = res.headers["content-type"] || "";
      if (!/^text\/(html|plain)\b/i.test(type)) {
        res.destroy();
        return reject(new Error("The link did not return a text or HTML page. For a PDF, download it and use Upload PDF."));
      }
      let total = 0;
      const chunks = [];
      res.on("data", chunk => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error("The website response is too large to import."));
          res.destroy();
        } else chunks.push(chunk);
      });
      res.on("end", () => resolve({text:Buffer.concat(chunks).toString("utf8"), type}));
    });
    req.on("error", reject);
    req.end();
  });
  if (!result.redirect) return {...result,url};
  if (redirects >= 4) throw new Error("The site redirected too many times.");
  return readPage(chartUrl(new URL(result.redirect,url).href),signal,redirects+1);
}

export function extractPageChart(html) {
  const $ = load(html);
  const encoded = $(".js-store[data-content]").attr("data-content");
  if (encoded) {
    try {
      const view = JSON.parse(encoded).store?.page?.data?.tab_view;
      if (typeof view?.wiki_tab?.content === "string") {
        const text = view.wiki_tab.content.replace(/\[\/?tab\]/gi,"").replace(/\[ch\]([^[]+)\[\/ch\]/gi,"$1");
        const capo = view.meta?.capo;
        return capo !== undefined ? "Capo: " + capo + "\n" + text : text;
      }
    } catch { /* Some sites use unrelated store metadata. */ }
  }
  $("script,style,nav,header,footer,aside,form,button,noscript,iframe,[hidden]").remove();
  const blocks = $("pre").toArray().map(el => $(el).text().trimEnd()).filter(Boolean);
  if (blocks.length) return blocks.join("\n\n");
  const content = $("article, main, [role=main]").first();
  if (!content.length) throw new Error("No chart text was found on this page. Try a direct chart link or a text-based PDF.");
  content.find("br").replaceWith("\n");
  content.find("p,div,li,tr,h1,h2,h3,h4,section").append("\n");
  return content.text();
}

export async function websiteDraft(link) {
  const page = await readPage(chartUrl(link), AbortSignal.timeout(12000));
  return {...importDraft(page.type.startsWith("text/plain") ? page.text : extractPageChart(page.text)), source:page.url.href};
}
