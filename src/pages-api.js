import {customShapes} from "./chart.js";
import {importDraft} from "./import-chart.js";

const repo=import.meta.env.VITE_GITHUB_REPOSITORY || "hithaaaa/Guitar-playbook";
const branch=import.meta.env.VITE_GITHUB_BRANCH || "main";
const endpoint="https://api.github.com/repos/"+repo;
const dataPath="data/mongodb/";
const defaultOrganization={order:[],tags:[],assignments:[],revision:0};
let credential="";
let pending=Promise.resolve();

const error=(message,status)=>Object.assign(new Error(message),{status});

async function github(path,options={},token=credential,accept="application/vnd.github+json") {
  const response=await fetch(endpoint+path,{
    ...options,cache:"no-store",
    headers:{Accept:accept,...(token ? {Authorization:"Bearer "+token} : {}),
      ...(options.body ? {"Content-Type":"application/json"} : {})}
  });
  if (!response.ok) {
    const detail=await response.json().catch(()=>({}));
    if ([409,422].includes(response.status) && options.method==="PUT") {
      throw error("This file changed or GitHub rejected the update. Reload the page and try again. "+(detail.message || ""),409);
    }
    throw error("GitHub: "+(detail.message || "request failed"),response.status);
  }
  return response;
}

export async function connectGitHub(token) {
  const response=await github("",{},token);
  const repository=await response.json();
  if (repository.permissions?.push===false) throw error("This account needs write access to the repository.",403);
  credential=token;
}

export function disconnectGitHub() { credential=""; }

function bytesToBase64(bytes) {
  let result="";
  for(let i=0;i<bytes.length;i+=8192) result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result);
}

function gitPath(name) { return "/contents/"+dataPath+name+".json"; }

async function read(name,token=credential) {
  if (!token) {
    const response=await fetch(new URL(dataPath+name+".json",location.href),{cache:"no-store"});
    if (!response.ok) throw error("The deployed data file could not be loaded.",response.status);
    return {rows:await response.json()};
  }
  const path=gitPath(name)+"?ref="+encodeURIComponent(branch);
  const info=await (await github(path,{},token,"application/vnd.github.object+json")).json();
  const rows=info.encoding==="base64"
    ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(info.content), char=>char.charCodeAt(0))))
    : await (await github(path,{},token,"application/vnd.github.raw+json")).json();
  return {rows,sha:info.sha};
}

function write(name,message,change) {
  const token=credential;
  if (!token) throw error("Connect GitHub in the navigation bar to save changes to the repository.",401);
  const task=pending.then(async ()=>{
    const {rows,sha}=await read(name,token);
    const result=change(rows);
    const bytes=new TextEncoder().encode(JSON.stringify(rows,null,2)+"\n");
    await github(gitPath(name),{method:"PUT",body:JSON.stringify({
      message,branch,sha,content:bytesToBase64(bytes)
    })},token);
    return result;
  });
  pending=task.catch(()=>{});
  return task;
}

function songRecord(rows,id) {
  const record=rows.find(song=>song.id===id && !song.deleted);
  if (!record) throw error("Song not found.",404);
  return record;
}

function chartReference(value) {
  if (value==="") return "";
  const url=new URL(value.trim());
  if (!["https:","http:"].includes(url.protocol) || url.username || url.password) {
    throw error("Use a public HTTP or HTTPS chart link.",400);
  }
  return url.href;
}

async function importLink(link) {
  const source=chartReference(link);
  let response;
  try { response=await fetch(source,{signal:AbortSignal.timeout(12000),credentials:"omit"}); }
  catch { throw error("This site does not allow direct browser imports. Upload a text-based PDF or paste the chart.",422); }
  if (!response.ok) throw error("The chart site returned HTTP "+response.status+".",422);
  const html=await response.text();
  if (html.length>2*1024*1024) throw error("This page is too large to import.",422);
  if (response.headers.get("content-type")?.includes("text/plain")) return {...importDraft(html),source};
  const doc=new DOMParser().parseFromString(html,"text/html");
  const embedded=doc.querySelector(".js-store[data-content]")?.getAttribute("data-content");
  if (embedded) {
    try {
      const view=JSON.parse(embedded).store?.page?.data?.tab_view;
      if (typeof view?.wiki_tab?.content==="string") {
        const text=view.wiki_tab.content.replace(/\[\/?tab\]/gi,"").replace(/\[ch\]([^[]+)\[\/ch\]/gi,"$1");
        return {...importDraft((view.meta?.capo!==undefined ? "Capo: "+view.meta.capo+"\n" : "")+text),source};
      }
    } catch { /* Fall through to visible text. */ }
  }
  doc.querySelectorAll("script,style,nav,header,footer,aside,form,button,iframe,[hidden]").forEach(element=>element.remove());
  const blocks=[...doc.querySelectorAll("pre")].map(element=>element.textContent).filter(text=>text.trim());
  const article=doc.querySelector("article,main,[role=main]");
  if (!blocks.length && !article) throw error("No chart text was found. Try a PDF or paste the text.",422);
  article?.querySelectorAll("br").forEach(element=>element.replaceWith("\n"));
  article?.querySelectorAll("p,div,li,tr,h1,h2,h3,h4").forEach(element=>element.append("\n"));
  return {...importDraft(blocks.join("\n\n") || article.textContent),source};
}

export async function pagesApi(path,{method="GET",body,signal}={}) {
  signal?.throwIfAborted();
  const input=body ? JSON.parse(body) : {};
  if (path==="/api/library" && method==="GET") {
    const [songs,chords,library]=await Promise.all(["fretbook_songs","fretbook_chords","fretbook_library"].map(name=>read(name)));
    const visible=songs.rows.filter(song=>!song.deleted).sort((a,b)=>a.title.localeCompare(b.title));
    const ids=new Set(visible.map(song=>song.id));
    const prefs=library.rows.find(row=>row._id==="organization") || defaultOrganization;
    return {
      songs:visible.map(({chart,notes,...song})=>song),chords:chords.rows,
      notes:library.rows.find(row=>row._id==="notebook")?.notes || "",
      organization:{order:prefs.order.filter(id=>ids.has(id)),tags:prefs.tags,
        assignments:prefs.assignments.filter(row=>ids.has(row.songId)),revision:prefs.revision}
    };
  }
  if (path==="/api/library/organization" && method==="PUT") {
    const {order,tags,assignments,revision}=input;
    return write("fretbook_library","Update song order and tags",rows=>{
      const index=rows.findIndex(row=>row._id==="organization");
      if ((rows[index]?.revision || 0)!==revision) throw error("The library changed. The latest order and tags have been loaded.",409);
      const next={order,tags,assignments,revision:revision+1};
      if (index===-1) rows.push({_id:"organization",...next});
      else rows[index]={...rows[index],...next};
      return next;
    });
  }
  if (path==="/api/library/notes" && method==="PATCH") {
    return write("fretbook_library","Update library notes",rows=>{
      const row=rows.find(row=>row._id==="notebook");
      if (row) row.notes=input.notes;
      else rows.push({_id:"notebook",notes:input.notes});
      return {notes:input.notes};
    });
  }
  if (path==="/api/import/website" && method==="POST") return importLink(input.url);
  if (path==="/api/songs" && method==="POST") {
    return write("fretbook_songs","Add song",rows=>{
      const id=crypto.randomUUID();
      const song={id,title:input.title.trim(),artist:input.artist.trim(),chart:"",capo:0,notes:""};
      rows.push({_id:{$oid:id.replaceAll("-","").slice(0,24)},...song});
      return song;
    });
  }
  const match=path.match(/^\/api\/songs\/([^/]+)(?:\/(notes|reference))?$/);
  if (!match) throw error("Endpoint not found.",404);
  const id=decodeURIComponent(match[1]);
  const field=match[2];
  if (method==="GET") return songRecord((await read("fretbook_songs")).rows,id);
  return write("fretbook_songs",method==="DELETE" ? "Delete song" : "Update song "+(field || "chart"),rows=>{
    const song=songRecord(rows,id);
    if (method==="DELETE") {
      song.deleted=true;
      return {deleted:true};
    }
    if (field==="notes") {
      song.notes=input.notes;
      return {notes:song.notes};
    }
    if (field==="reference") {
      song.chartSource=chartReference(input.reference);
      return {chartSource:song.chartSource};
    }
    song.chart=input.chart.trim();
    song.capo=input.capo;
    song.shapes=customShapes(song.chart.replace(/\r\n/g,"\n"));
    if (input.source!==undefined) {
      delete song.excerpt;
      if (input.source===null) delete song.chartSource;
      else song.chartSource=chartReference(input.source);
    }
    return song;
  });
}
