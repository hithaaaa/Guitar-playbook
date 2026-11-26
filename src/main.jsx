import React, {useEffect, useMemo, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {chordKey, customShapes, parseChart} from "./chart.js";
import {orderedSongs, moveSong} from "./library-order.js";
import {continueBullet, toggleBullets} from "./notes.js";
import {oauthConfigured, startGitHubLogin, finishGitHubLogin} from "./github-login.js";
import "./style.css";

const hostedPages = import.meta.env.MODE==="pages";
async function api(path, options) {
  if (hostedPages) return (await import("./pages-api.js")).pagesApi(path, options);
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "Request failed."), {status:response.status});
  return data;
}

function Icon({kind, size=18}) {
  const paths = {
    search:<><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4 4"/></>,
    music:<><path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/></>,
    edit:<><path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/></>,
    play:<path d="m8 5 11 7-11 7Z" fill="currentColor"/>,
    pause:<><path d="M9 5v14M15 5v14" strokeWidth="3"/></>,
    link:<><path d="M13 5h6v6m0-6-9 9M10 5H5v14h14v-5"/></>,
    capo:<><path d="M6 4v16M18 4v16M12 4v16M3 9h18v5H3z" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

function Diagram({name, frets}) {
  if (!frets) return <p className="missing-shape">No saved shape</p>;
  const pressed = frets.filter(fret => fret > 0);
  const start = Math.max(1, Math.max(...pressed) - 3, Math.min(...pressed) > 4 && Number.isFinite(Math.min(...pressed)) ? Math.min(...pressed) : 1);
  return <svg className="diagram" viewBox="0 0 120 119" role="img" aria-label={name + " fingering, low E to high E: " + frets.map(fret => fret < 0 ? "muted" : fret === 0 ? "open" : fret).join(", ")}>
    {Array.from({length:5}, (_,i) => <line key={i} x1="24" y1={30+i*16} x2="104" y2={30+i*16} stroke="var(--grid)" strokeWidth={!i && start===1 ? 3 : 1}/>)}
    {start>1 && <text x="13" y="41" className="fret-label">{start}fr</text>}
    {frets.map((fret,i) => {
      const x=24+i*16;
      return <g key={i}>
        <line x1={x} y1="30" x2={x} y2="94" stroke="var(--grid)"/>
        {fret===0 && <circle cx={x} cy="18" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.4"/>}
        {fret===-1 && <path d={`M${x-3} 15l6 6m0-6-6 6`} stroke="currentColor" strokeWidth="1.3"/>}
        {fret>0 && <circle cx={x} cy={38+(fret-start)*16} r="5.5" fill="var(--accent)"/>}
        <text x={x} y="110" className="fret-label">{"EADGBe"[i]}</text>
      </g>;
    })}
  </svg>;
}

function Chord({name, frets}) {
  const [open,setOpen] = useState(false);
  return <span className="chord-wrap">
    <button type="button" className="chord" aria-expanded={open} onClick={() => setOpen(!open)}
      onBlur={() => setOpen(false)} onKeyDown={event => {if(event.key==="Escape") {setOpen(false); event.currentTarget.blur();}}}>{name}</button>
    <span className={open ? "popover shown" : "popover"} ><strong>{name}</strong><Diagram name={name} frets={frets}/></span>
  </span>;
}

function Chart({lines, shapes}) {
  return <div className="chart">
    {lines.map((line, i) => {
      if(line.type==="section") return <h2 key={i}>{line.text}</h2>;
      if(line.type==="tab") return <pre key={i}>{line.text || " "}</pre>;
      if(line.type==="lyric") return <div className="lyric" key={i}>{line.text || "\u00a0"}</div>;
      return <div className="chord-line" key={i}>
        {line.before && <span className="prefix">{line.before}</span>}
        {line.segments.map(({chord,text}, index) => <span key={index} className="segment">
          <Chord name={chord} frets={shapes.get(chordKey(chord))}/>
          <span className="words">{text || "\u00a0"}</span>
        </span>)}
      </div>;
    })}
  </div>;
}

const colors = ["plum","teal","blue","amber","rose","green","indigo","rust"];
function TagLabel({tag}) {
  const hash = [...tag.toLowerCase()].reduce((value,character)=>(value*31+character.codePointAt(0))>>>0,0);
  return <span className={"tag-label tag-"+colors[hash%colors.length]}>{tag}</span>;
}

function NotesEditor({initialNotes,endpoint,label,large=false,onUpdate}) {
  const [notes,setNotes] = useState(initialNotes);
  const [error,setError] = useState("");
  const saved = useRef(initialNotes);
  const queue = useRef(Promise.resolve());
  const editor = useRef(null);

  function save() {
    const value=notes;
    onUpdate(value);
    queue.current=queue.current.then(async ()=>{
      if(value===saved.current) return;
      try {
        await api(endpoint,{
          method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({notes:value})
        });
        saved.current=value;
        setError("");
      } catch(error) {
        setError("Notes could not be saved. Focus the notes and click away to retry. " + error.message);
      }
    });
  }

  function apply(change) {
    if (!change || change.value.length>10000) return;
    const input=editor.current;
    setNotes(change.value);
    requestAnimationFrame(()=>{
      if(input.isConnected) {
        input.focus();
        input.setSelectionRange(change.start,change.end);
      }
    });
  }

  function bullets() {
    const input=editor.current;
    apply(toggleBullets(notes,input.selectionStart,input.selectionEnd));
  }

  function keyDown(event) {
    const input=event.currentTarget;
    if (event.ctrlKey && event.shiftKey && !event.altKey && (event.code==="Digit8" || event.key==="*")) {
      event.preventDefault();
      bullets();
    } else if (event.key==="Enter" && !event.shiftKey && input.selectionStart===input.selectionEnd) {
      const change=continueBullet(notes,input.selectionStart);
      if (change) { event.preventDefault(); apply(change); }
    }
  }

  return <div className={large ? "song-notes notes-large" : "song-notes"}>
    <div className="notes-heading">
      <label htmlFor="notes-input">{label}</label>
      {large && <button type="button" className="bullet-button" title="Toggle bullets (Ctrl+Shift+8)"
        onMouseDown={event=>event.preventDefault()} onClick={bullets}>• Bullets</button>}
    </div>
    <textarea ref={editor} id="notes-input" placeholder="Add your notes…" rows={large ? 12 : 3} maxLength={10000} value={notes}
      onChange={event=>setNotes(event.target.value)} onKeyDown={keyDown} onBlur={save}/>
    {error && <p role="alert" className="tag-feedback">{error}</p>}
  </div>;
}

function ChartReference({song,onUpdate}) {
  const reference=song.chartSource ?? song.source ?? "";
  const [editing,setEditing]=useState(false);
  const [value,setValue]=useState(reference);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const result=await api("/api/songs/"+encodeURIComponent(song.id)+"/reference",{
        method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({reference:value})
      });
      onUpdate(result.chartSource);
      setEditing(false);
    } catch(error) { setError(error.message); }
    finally { setSaving(false); }
  }
  if (editing) return <form className="reference-editor" onSubmit={save}>
    <label htmlFor="reference-url">Chart reference link</label>
    <input id="reference-url" type="url" placeholder="https://…" value={value} maxLength={2048}
      disabled={saving} onChange={event=>setValue(event.target.value)}/>
    <div><button disabled={saving}>Save link</button><button type="button" disabled={saving} onClick={()=>setEditing(false)}>Cancel</button></div>
    {error && <p role="alert" className="tag-feedback">{error}</p>}
  </form>;
  return <>
    {reference && <a href={reference} target="_blank" rel="noreferrer"><Icon kind="link"/>Chart reference</a>}
    <button type="button" onClick={()=>{setValue(reference);setError("");setEditing(true);}}>{reference ? "Edit link" : "Add reference"}</button>
  </>;
}

function GitHubConnection({onConnect}) {
  const [open,setOpen]=useState(false);
  const [connected,setConnected]=useState(false);
  const [login,setLogin]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!oauthConfigured) return;
    finishGitHubLogin().then(async result=>{
      if(!result) return;
      await (await import("./pages-api.js")).connectGitHub(result.token);
      setLogin(result.login);
      setConnected(true);
      onConnect();
    }).catch(error=>setError(error.message));
  }, []);

  async function connect(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const token=new FormData(event.currentTarget).get("token").trim();
    try {
      await (await import("./pages-api.js")).connectGitHub(token);
      setConnected(true);
      setOpen(false);
      onConnect();
    } catch(error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function disconnect() {
    (await import("./pages-api.js")).disconnectGitHub();
    setConnected(false);
    setLogin("");
  }
  if (oauthConfigured) return <div className="github-connection">
    {connected ? <button onClick={disconnect} title={"Signed in as "+login}>Sign out</button> :
      <button onClick={()=>startGitHubLogin().catch(error=>setError(error.message))}>Sign in with GitHub</button>}
    {error && <div className="github-error" role="alert">{error}</div>}
  </div>;
  return <div className="github-connection">
    {connected ? <button onClick={disconnect}>Disconnect GitHub</button> :
      <button aria-expanded={open} onClick={()=>setOpen(!open)}>Connect GitHub</button>}
    {open && <form onSubmit={connect}>
      <label htmlFor="github-token">Repository access token</label>
      <input id="github-token" name="token" type="password" required autoComplete="off"/>
      <p>Use a fine-grained token for this repository with Contents read and write. It stays in this tab until reload.</p>
      <button disabled={busy}>Connect</button>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>;
}

function App() {
  const [notebook,setNotebook] = useState("");
  const [page,setPage] = useState(() => location.hash==="#songs" ? "songs" : "practice");
  const [library,setLibrary] = useState(null);
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [organization,setOrganization] = useState({order:[],tags:[],assignments:[],revision:0});
  const [tagFilter,setTagFilter] = useState("");
  const [newTag,setNewTag] = useState("");
  const [libraryStatus,setLibraryStatus] = useState("");
  const [libraryError,setLibraryError] = useState("");
  const [organizing,setOrganizing] = useState(false);
  const organizationPending = useRef(false);
  const draggedSong = useRef(null);
  const [dropTarget,setDropTarget] = useState(null);
  const [newTitle,setNewTitle] = useState("");
  const [newArtist,setNewArtist] = useState("");
  const [addingSong,setAddingSong] = useState(false);
  const [changingSongs,setChangingSongs] = useState(false);
  const [songError,setSongError] = useState("");
  const [query,setQuery] = useState("");
  const [id,setId] = useState("last-light");
  const [song,setSong] = useState(null);
  const [capo,setCapo] = useState(0);
  const [speed,setSpeed] = useState(32);
  const [playing,setPlaying] = useState(false);
  const [editing,setEditing] = useState(false);
  const [draft,setDraft] = useState("");
  const [importing,setImporting] = useState(false);
  const [link,setLink] = useState("");
  const [pdf,setPdf] = useState(null);
  const [importMessage,setImportMessage] = useState("");
  const [importError,setImportError] = useState("");
  const [draftSource,setDraftSource] = useState(undefined);
  const [saving,setSaving] = useState(false);
  const [saveError,setSaveError] = useState("");
  const [loadError,setLoadError] = useState("");
  const selected = useRef(id);
  useEffect(() => {
    const changed=()=>{
      setPage(location.hash==="#songs" ? "songs" : "practice");
      setPlaying(false);
      window.scrollTo({top:0,behavior:"instant"});
    };
    window.addEventListener("hashchange",changed);
    return ()=>window.removeEventListener("hashchange",changed);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api("/api/library", {signal:controller.signal}).then(data => {setLibrary(data); setOrganization(data.organization); setNotebook(data.notes || "");
      if (!data.songs.some(entry=>entry.id===selected.current)) { selected.current=data.songs[0]?.id || ""; setId(selected.current); }}).catch(error => {
      if(error.name!=="AbortError") setError(error.message);
    });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if(!library || !id) return;
    const controller = new AbortController();
    api("/api/songs/"+encodeURIComponent(id), {signal:controller.signal}).then(song => {
      if(controller.signal.aborted) return;
      setSong(song);
      setCapo(song.capo);
    }).catch(error => {if(error.name!=="AbortError") setLoadError(error.message);});
    return () => controller.abort();
  }, [id, library, retry]);

  useEffect(() => {
    if(!playing) return;
    let previous, remainder=0, frame;
    function tick(time) {
      const scroller = document.scrollingElement;
      if(scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) {
        setPlaying(false);
        return;
      }
      remainder += previous===undefined ? 0 : Math.min(50,time-previous)*speed/1000;
      previous=time;
      const pixels=Math.floor(remainder);
      if(pixels) {
        window.scrollBy({top:pixels, behavior:"instant"});
        remainder-=pixels;
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing,speed]);

  const chartText = editing ? draft : song?.chart || "";
  const lines = useMemo(() => parseChart(chartText), [chartText]);
  const names = useMemo(() => [...new Set(lines.flatMap(line => line.segments?.map(part => part.chord).filter(Boolean) || []))], [lines]);
  const shapes = useMemo(() => new Map([...(library?.chords || []), ...(editing ? customShapes(draft.replace(/\r\n/g,"\n")) : song?.shapes || [])].map(chord => [chord.name,chord.frets])), [library,song?.shapes,editing,draft]);
  const normalize = value => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "");
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  const ranked = orderedSongs(library?.songs || [], organization.order);
  const tagsBySong = new Map(organization.assignments.map(entry=>[entry.songId,entry.tags]));
  const visible = ranked.filter(entry => {
    const haystack = normalize([entry.title,entry.artist,entry.aliases].join(" "));
    return (!tagFilter || tagsBySong.get(entry.id)?.includes(tagFilter)) &&
      tokens.every(token => haystack.includes(token));
  });

  async function saveOrganization(change, message) {
    if (organizationPending.current) return false;
    organizationPending.current=true;
    setOrganizing(true);
    setLibraryStatus("");
    setLibraryError("");
    try {
      setOrganization(await api("/api/library/organization",{
        method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({...organization,...change})
      }));
      setLibraryStatus(message);
      return true;
    } catch(error) {
      if (error.status===409) {
        try {
          const latest=await api("/api/library");
          setOrganization(latest.organization);
          if (!latest.organization.tags.includes(tagFilter)) setTagFilter("");
        } catch {
          setLibraryError("The library changed in another tab. Reload to get the latest order and tags.");
          return false;
        }
      }
      setLibraryError(error.message);
      return false;
    } finally {
      organizationPending.current=false;
      setOrganizing(false);
    }
  }

  async function createTag(event) {
    event.preventDefault();
    const name=newTag.trim();
    if (!name || organizing) return;
    if (organization.tags.some(tag=>tag.toLowerCase()===name.toLowerCase())) {
      setLibraryError("A tag with that name already exists.");
      return;
    }
    if (await saveOrganization({tags:[...organization.tags,name]}, "Tag created.")) setNewTag("");
  }

  function toggleTag(tag) {
    const assigned=tagsBySong.get(id) || [];
    const tags=assigned.includes(tag) ? assigned.filter(item=>item!==tag) : [...assigned,tag];
    const assignments=organization.assignments.filter(entry=>entry.songId!==id);
    if (tags.length) assignments.push({songId:id,tags});
    saveOrganization({assignments}, "Song tags saved.");
  }

  function reorder(from, target, after) {
    const order=moveSong(ranked,visible,from,target,after);
    if (order) saveOrganization({order}, "Song order saved.");
  }

  function clearDrag() {
    draggedSong.current=null;
    setDropTarget(null);
  }

  function isLowerHalf(event) {
    const bounds=event.currentTarget.getBoundingClientRect();
    return event.clientY>bounds.top+bounds.height/2;
  }

  async function deleteTag(tag) {
    if (!window.confirm("Delete the tag “"+tag+"” from the library and all songs?")) return;
    const assignments=organization.assignments
      .map(entry=>({...entry,tags:entry.tags.filter(item=>item!==tag)}))
      .filter(entry=>entry.tags.length);
    if (await saveOrganization({tags:organization.tags.filter(item=>item!==tag),assignments}, "Tag deleted.")) {
      if (tagFilter===tag) setTagFilter("");
    }
  }

  async function addSong(event) {
    event.preventDefault();
    if (!newTitle.trim() || changingSongs || saving || importing) return;
    if (hasUnsavedChart() && !window.confirm("Discard unsaved chart changes?")) return;
    setChangingSongs(true);
    setSongError("");
    try {
      const added=await api("/api/songs",{
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({title:newTitle,artist:newArtist})
      });
      setLibrary(previous=>({...previous,songs:[...previous.songs,added].sort((a,b)=>a.title.localeCompare(b.title))}));
      setQuery("");
      setTagFilter("");
      setNewTitle("");
      setNewArtist("");
      setAddingSong(false);
      selectSong(added.id);
    } catch(error) { setSongError(error.message); }
    finally { setChangingSongs(false); }
  }

  async function deleteSong() {
    if (changingSongs || saving || importing || organizing) return;
    const deleted=song.id;
    if (!window.confirm("Delete “"+song.title+"” from the songbook?")) return;
    setChangingSongs(true);
    setSongError("");
    try {
      await api("/api/songs/"+encodeURIComponent(deleted),{method:"DELETE"});
      setLibrary(previous=>({...previous,songs:previous.songs.filter(entry=>entry.id!==deleted)}));
      setOrganization(previous=>({...previous,order:previous.order.filter(item=>item!==deleted),
        assignments:previous.assignments.filter(entry=>entry.songId!==deleted)}));
      if(selected.current===deleted) selectSong(visible.find(entry=>entry.id!==deleted)?.id || ranked.find(entry=>entry.id!==deleted)?.id || "");
    } catch(error) { setSongError(error.message); }
    finally { setChangingSongs(false); }
  }

  function hasUnsavedChart() {
    return editing && song && (draft!==song.chart || capo!==song.capo);
  }

  function choose(next) {
    if (next===id || saving || importing || changingSongs) return;
    if (hasUnsavedChart() && !window.confirm("Discard unsaved chart changes?")) return;
    selectSong(next);
  }
  function selectSong(next) {
    selected.current=next;
    setId(next);
    setSong(null);
    setLoadError("");
    setSaveError("");
    setPlaying(false);
    setEditing(false);
    if (page==="practice") window.scrollTo({top:0, behavior:"instant"});
  }

  function edit() {
    setDraft(song.chart);
    setDraftSource(undefined);
    setLink("");
    setPdf(null);
    setImportMessage("");
    setImportError("");
    setSaveError("");
    setPlaying(false);
    setEditing(true);
  }

  async function loadDraft(kind) {
    setImporting(true);
    setImportError("");
    setImportMessage("");
    try {
      let imported;
      if (kind==="pdf") {
        const {pdfDraft} = await import("./pdf-import.js");
        imported = await pdfDraft(pdf);
      } else {
        imported = await api("/api/import/website", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({url:link.trim()})
        });
      }
      setDraft(imported.chart);
      setDraftSource(imported.source ?? null);
      if (imported.capo!==undefined) setCapo(imported.capo);
      setImportMessage("Draft loaded. Review the text and chord placement before saving.");
    } catch (error) {
      setImportError(error.message);
    } finally {
      setImporting(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (importing || saving) return;
    setSaveError("");
    setSaving(true);
    try {
      const updated = await api("/api/songs/"+encodeURIComponent(id), {
        method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({chart:draft,capo,source:draftSource})
      });
      if(selected.current===updated.id) {
        setSong(updated);
        setEditing(false);
      }
    } catch(error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const updateSong = (songId,change) => setSong(current=>current?.id===songId ? {...current,...change} : current);
  return <>
    <header className="topbar"><div className="top-inner"><span className="logo"><Icon kind="music" size={22}/></span><span className="wordmark">Fretbook</span><nav className="top-nav" aria-label="Songbook pages">
      <a href="#practice" aria-current={page==="practice" ? "page" : undefined}>Practice</a>
      <a href="#songs" aria-current={page==="songs" ? "page" : undefined}>Songs</a>
    </nav>{hostedPages && <GitHubConnection onConnect={()=>setRetry(value=>value+1)}/>}</div></header>
    <main className={page==="songs" ? "layout all-songs" : "layout practice-layout"}>
      <nav className="library" aria-label="Song library">
        <div className="library-title">{page==="songs" ? <h1>All songs</h1> : <h2>Library</h2>}{library && <span>{library.songs.length} songs</span>}</div>
        {library && <div className="library-controls">
          <button type="button" className="add-song" aria-label="Add song" title="Add song"
            aria-expanded={addingSong} onClick={()=>setAddingSong(!addingSong)}>+</button>
          <select aria-label="Filter by tag" value={tagFilter} onChange={event=>{setTagFilter(event.target.value);clearDrag();}}>
            <option value="">All tags</option>
            {organization.tags.map(tag=><option key={tag}>{tag}</option>)}
          </select>
        </div>}
        {addingSong && <form className="song-create" onSubmit={addSong}>
          <input aria-label="Song title" placeholder="Song title" maxLength={120} required value={newTitle} onChange={event=>setNewTitle(event.target.value)}/>
          <input aria-label="Artist (optional)" placeholder="Artist (optional)" maxLength={120} value={newArtist} onChange={event=>setNewArtist(event.target.value)}/>
          <button className="primary" disabled={changingSongs || saving || importing || !newTitle.trim()}>Create song</button>
        </form>}
        {songError && <p className="tag-feedback" role="alert">{songError}</p>}
        <label className="search"><Icon kind="search"/><input aria-label="Search by song or artist" placeholder="Find a song or artist" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <div className="song-list">
          {visible.map((entry,index) => <div key={entry.id}
            className={"song-row" + (dropTarget?.id===entry.id ? (dropTarget.after ? " drop-after" : " drop-before") : "")}
            draggable={!organizing}
            onDragStart={event=>{
              draggedSong.current=entry.id;
              event.dataTransfer.setData("text/plain",entry.id);
              event.dataTransfer.effectAllowed="move";
            }}
            onDragOver={event=>{
              if (!draggedSong.current || draggedSong.current===entry.id || organizing) return;
              event.preventDefault();
              event.dataTransfer.dropEffect="move";
              setDropTarget({id:entry.id,after:isLowerHalf(event)});
            }}
            onDragLeave={event=>{
              if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget(null);
            }}
            onDrop={event=>{
              if (!draggedSong.current) return;
              event.preventDefault();
              reorder(draggedSong.current,entry.id,isLowerHalf(event));
              clearDrag();
            }}
            onDragEnd={clearDrag}>
            <button className={id===entry.id ? "song active" : "song"} aria-current={id===entry.id ? "true" : undefined} onClick={() => choose(entry.id)}>
              <span>{entry.title}</span>{entry.artist && <small>{entry.artist}</small>}
              {!!tagsBySong.get(entry.id)?.length && <span className="tag-labels">{tagsBySong.get(entry.id).map(tag=><TagLabel key={tag} tag={tag}/>)}</span>}
            </button>
            <button type="button" className="drag-grip" title="Drag or use Up and Down to reorder"
              aria-label={"Reorder "+entry.title} aria-describedby="reorder-help"
              aria-disabled={organizing || visible.length<2}
              onKeyDown={event=>{
                if (!["ArrowUp","ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                const down=event.key==="ArrowDown";
                const target=visible[index+(down ? 1 : -1)];
                if (target && !organizing) reorder(entry.id,target.id,down);
              }}><span aria-hidden="true">⠿</span></button>
          </div>)}
          {library && !visible.length && <p className="muted">No matching songs.</p>}
        </div>
        <span className="sr-only" id="reorder-help">Use the Up and Down arrow keys to move this song.</span>
        {library && <section className="tag-manager" aria-labelledby="tags-title">
          <h2 id="tags-title">Tags</h2>
          <form className="tag-create" onSubmit={createTag}>
            <input aria-label="New tag name" placeholder="New tag" maxLength={40} value={newTag} onChange={event=>setNewTag(event.target.value)} disabled={organizing}/>
            <button type="submit" disabled={organizing || !newTag.trim()}>Add tag</button>
          </form>
          {!!organization.tags.length && <div className="tag-options">
            {song && <p className="muted">Assign to {song.title}</p>}
            {organization.tags.map(tag=><div className="tag-option" key={tag}>
              <label>{song && <input type="checkbox" disabled={organizing || changingSongs} checked={tagsBySong.get(id)?.includes(tag) || false}
                onChange={()=>toggleTag(tag)}/>}<TagLabel tag={tag}/></label>
              <button type="button" className="tag-delete" title="Delete tag" aria-label={"Delete tag "+tag}
                disabled={organizing || changingSongs} onClick={()=>deleteTag(tag)}>×</button>
            </div>)}
          </div>}
          {libraryError && <p className="tag-feedback" role="alert">{libraryError}</p>}
          {libraryStatus && <p className="sr-only" role="status">{libraryStatus}</p>}
        </section>}
      </nav>
      {error ? <section className="sheet empty"><h1>Connect to MongoDB</h1><p role="alert">{error}</p><button className="primary" onClick={()=>setRetry(retry+1)}>Retry connection</button></section>
      : page==="songs" && library ? <section className="sheet all-songs-notes" aria-label="Library notebook">
          <NotesEditor key="notebook" initialNotes={notebook} endpoint="/api/library/notes" label="Library notes" large onUpdate={setNotebook}/>
        </section>
      : loadError ? <section className="sheet empty" role="alert"><p>{loadError}</p><button className="primary" onClick={() => {setLoadError("");setRetry(retry+1);}}>Retry loading chart</button></section>
      : !song ? <section className="sheet empty" aria-live="polite">{library && !id ? "Add a song to get started." : "Loading songbook…"}</section>
      : <>
        <article className="sheet">
          <div className="song-header">
            <div className="song-heading">
              <div className="eyebrow">{song.id==="last-light" ? "PRACTICE CHART" : song.excerpt ? "CHART EXCERPT" : "SONGBOOK"}</div>
              <h1>{song.title}</h1>
              {song.artist && <p className="artist">{song.artist}</p>}
              {!!tagsBySong.get(id)?.length && <div className="tag-labels song-heading-tags">{tagsBySong.get(id).map(tag=><TagLabel key={tag} tag={tag}/>)}</div>}
              <div className="song-actions">
                <ChartReference key={song.id} song={song} onUpdate={chartSource=>updateSong(song.id,{chartSource})}/>
                {!editing && <button onClick={edit}><Icon kind="edit"/>{song.chart ? "Edit chart" : "Import chart"}</button>}
                <button type="button" className="delete-song" onClick={deleteSong} disabled={changingSongs || organizing || saving || importing}>Delete song</button>
              </div>
            </div>
            <NotesEditor key={song.id} initialNotes={song.notes || ""} endpoint={"/api/songs/"+encodeURIComponent(song.id)+"/notes"} label="Song notes" onUpdate={notes=>updateSong(song.id,{notes})}/>
          </div>
          <div className="controls">
            <label className="control"><Icon kind="capo"/> Capo <select value={capo} disabled={saving || importing} onChange={event=>setCapo(Number(event.target.value))}>{Array.from({length:13},(_,fret)=><option key={fret} value={fret}>{fret ? "Fret "+fret : "None"}</option>)}</select></label>
            {song.chart && !editing && <>
              <button className={playing ? "play enabled" : "play"} aria-pressed={playing} onClick={()=>setPlaying(!playing)}><Icon kind={playing ? "pause" : "play"}/>{playing ? "Pause" : "Autoscroll"}</button>
              <label className="speed">Speed <input type="range" min="10" max="120" step="1" value={speed} onChange={event=>setSpeed(Number(event.target.value))}/><output>{speed} px/s</output></label>
            </>}
          </div>
          {editing ? <form className="editor" onSubmit={save}>
            <fieldset className="import-box" disabled={importing || saving}>
              <legend>Import into draft</legend>
              <p>Loading a source replaces the editor text. Your saved chart stays intact until you choose Save to MongoDB.</p>
              <div className="import-row">
                <label htmlFor="pdf-file">Upload PDF</label>
                <input id="pdf-file" type="file" accept=".pdf,application/pdf" onChange={event=>setPdf(event.target.files[0] || null)}/>
                <button type="button" disabled={!pdf} onClick={()=>loadDraft("pdf")}>Load PDF</button>
              </div>
              <div className="import-row">
                <label htmlFor="chart-link">Website link</label>
                <input id="chart-link" type="text" inputMode="url" placeholder="https://…" maxLength={2048} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();if(link.trim()) loadDraft("website");}}} value={link} onChange={event=>setLink(event.target.value)}/>
                <button type="button" disabled={!link.trim()} onClick={()=>loadDraft("website")}>Load link</button>
              </div>
            </fieldset>
            {importing && <p role="status">Extracting chart…</p>}
            {importMessage && <p role="status">{importMessage}</p>}
            {importError && <p role="alert">{importError}</p>}
            <label htmlFor="chart-input">ChordPro chart</label>
            <p>Place a chord in brackets immediately before its lyric, as in <code>[G]Sing [D]with me</code>. Set the capo above before saving.</p><p>For an unlisted chord, add a shape such as <code>{"{define: Cadd9 frets x 3 2 0 3 3}"}</code>. List the strings from low E to high E.</p>
            <textarea id="chart-input" value={draft} maxLength={100000} disabled={saving || importing} onChange={event=>setDraft(event.target.value)} rows={15} spellCheck="false" />
            {saveError && <p role="alert">{saveError}</p>}
            <div><button className="primary" disabled={saving || importing}>{saving ? "Saving…" : "Save to MongoDB"}</button><button type="button" disabled={saving || importing} onClick={()=>{setEditing(false);setCapo(song.capo);}}>Cancel</button></div>
            {draft.trim() && <section className="draft-preview"><h2>Draft preview</h2><Chart lines={lines} shapes={shapes}/></section>}
          </form> : song.chart ? <Chart lines={lines} shapes={shapes}/> : <div className="empty"><h2>Ready for your chart</h2><p>Import lyrics and chords you’re authorized to use.</p><button className="primary" onClick={edit}>Import chart</button></div>}
        </article>
        <aside className="rail" aria-label="Song chords">
          <div className="rail-header"><h2>Chord shapes</h2><span>{song.tuning && song.tuning!=="E A D G B E" ? song.tuning : "Standard tuning"}</span></div>
          <div className="chord-list" tabIndex={0} aria-label="Scrollable chord diagrams">
            {names.length ? names.map(name => <div className="shape" key={name}><strong>{name}</strong><Diagram name={name} frets={shapes.get(chordKey(name))}/></div>)
              : <p className="muted">Chord shapes appear here when you add a chart.</p>}
          </div>
        </aside>
      </>}
    </main>
  </>;
}

createRoot(document.getElementById("root")).render(<App/>);
