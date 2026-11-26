import express from "express";
import {randomUUID} from "node:crypto";
import { fileURLToPath } from "node:url";
import { mongo, seed } from "./db.js";

import { customShapes } from "./src/chart.js";
import { chartUrl, websiteDraft } from "./website-import.js";

const app = express();
const client = mongo();
let database;
async function db() {
  database ??= client.connect().then(async () => {
    const database = client.db();
    await seed(database);
    return database;
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

app.use(express.json({limit:"256kb"}));
const activeSong = {deleted:{$ne:true}};
const organizationKey = "organization";
const defaultOrganization = {order:[], tags:[], assignments:[], revision:0};

app.get("/api/library", async (req, res) => {
  const database = await db();
  const [songs, chords, organization, notebook] = await Promise.all([
    database.collection("fretbook_songs").find(activeSong, {projection:{_id:0, chart:0, notes:0}}).sort({title:1}).toArray(),
    database.collection("fretbook_chords").find({}, {projection:{_id:0}}).toArray(),
    database.collection("fretbook_library").findOne({_id:organizationKey}, {projection:{_id:0}}),
    database.collection("fretbook_library").findOne({_id:"notebook"}, {projection:{notes:1}})
  ]);
  const prefs = organization ?? defaultOrganization;
  const ids = new Set(songs.map(song=>song.id));
  res.json({songs,chords,notes:notebook?.notes ?? "",organization:{
    ...prefs,order:prefs.order.filter(id=>ids.has(id)),assignments:prefs.assignments.filter(entry=>ids.has(entry.songId))
  }});
});
app.patch("/api/library/notes", async (req,res) => {
  const {notes} = req.body ?? {};
  if (typeof notes!=="string" || notes.length>10000) return res.status(400).json({error:"Notes must be at most 10,000 characters."});
  await (await db()).collection("fretbook_library").updateOne({_id:"notebook"},{$set:{notes}},{upsert:true});
  res.json({notes});
});
app.put("/api/library/organization", async (req,res) => {
  const {order,tags,assignments,revision} = req.body ?? {};
  const database = await db();
  const songIds = new Set(await database.collection("fretbook_songs").distinct("id",activeSong));
  const unique = values => new Set(values).size===values.length;
  if (!Number.isSafeInteger(revision) || revision<0 ||
      !Array.isArray(order) || !order.every(id=>songIds.has(id)) || !unique(order) ||
      !Array.isArray(tags) || !tags.every(tag=>typeof tag==="string" && tag.length && tag.length<=40 && tag===tag.trim()) ||
      !unique(tags.map(tag=>tag.toLowerCase())) ||
      !Array.isArray(assignments) || !assignments.every(entry=>entry && songIds.has(entry.songId) &&
        Array.isArray(entry.tags) && entry.tags.length && unique(entry.tags) && entry.tags.every(tag=>tags.includes(tag))) ||
      !unique(assignments.map(entry=>entry.songId))) {
    return res.status(400).json({error:"Invalid library organization."});
  }
  const collection = database.collection("fretbook_library");
  const updated = {order,tags,assignments,revision:revision+1};
  try {
    const result = await collection.updateOne({_id:organizationKey, revision}, {$set:updated}, {upsert:revision===0});
    if (result.matchedCount || result.upsertedCount) return res.json(updated);
  } catch (error) {
    if (error.code!==11000) throw error;
  }
  res.status(409).json({error:"The library changed in another tab. The latest order and tags have been loaded."});
});
app.post("/api/songs", async (req,res) => {
  const {title,artist} = req.body ?? {};
  if (typeof title!=="string" || !title.trim() || title.length>120 || typeof artist!=="string" || artist.length>120) {
    return res.status(400).json({error:"Enter a song title and an optional artist, up to 120 characters each."});
  }
  const song = {id:randomUUID(),title:title.trim(),artist:artist.trim(),chart:"",capo:0,notes:""};
  await (await db()).collection("fretbook_songs").insertOne({...song});
  res.status(201).json(song);
});
app.delete("/api/songs/:id", async (req,res) => {
  const result = await (await db()).collection("fretbook_songs").updateOne(
    {id:req.params.id,...activeSong}, {$set:{deleted:true}}
  );
  if (!result.matchedCount) return res.status(404).json({error:"Song not found."});
  res.json({deleted:true});
});
app.patch("/api/songs/:id/reference", async (req,res) => {
  const {reference} = req.body ?? {};
  if (typeof reference!=="string" || reference.length>2048) {
    return res.status(400).json({error:"Enter a chart reference under 2,048 characters."});
  }
  let chartSource="";
  if (reference.trim()) {
    try { chartSource=chartUrl(reference.trim()).href; }
    catch(error) { return res.status(400).json({error:error.message}); }
  }
  const result=await (await db()).collection("fretbook_songs").updateOne(
    {id:req.params.id,...activeSong}, {$set:{chartSource}}
  );
  if (!result.matchedCount) return res.status(404).json({error:"Song not found."});
  res.json({chartSource});
});
app.patch("/api/songs/:id/notes", async (req,res) => {
  const {notes} = req.body ?? {};
  if (typeof notes!=="string" || notes.length>10000) return res.status(400).json({error:"Song notes must be at most 10,000 characters."});
  const result = await (await db()).collection("fretbook_songs").updateOne(
    {id:req.params.id,...activeSong}, {$set:{notes}}
  );
  if (!result.matchedCount) return res.status(404).json({error:"Song not found."});
  res.json({notes});
});
app.get("/api/songs/:id", async (req, res) => {
  const song = await (await db()).collection("fretbook_songs").findOne({id:req.params.id,...activeSong}, {projection:{_id:0}});
  if (!song) return res.status(404).json({error:"Song not found."});
  res.json(song);
});
app.post("/api/import/website", async (req, res) => {
  const {url} = req.body ?? {};
  if (typeof url !== "string" || url.length > 2048) return res.status(400).json({error:"Enter a website link under 2,048 characters."});
  try {
    res.json(await websiteDraft(url));
  } catch (error) {
    const unavailable = error.code || error.name === "TimeoutError" || error.name === "AbortError";
    res.status(422).json({error:unavailable ? "The website could not be reached. Try again or upload a PDF." : error.message});
  }
});
app.put("/api/songs/:id", async (req, res) => {
  const {chart, capo, source} = req.body ?? {};
  if (typeof chart !== "string" || chart.length > 100000 || !Number.isInteger(capo) || capo < 0 || capo > 12) {
    return res.status(400).json({error:"Enter a chart under 100,000 characters and a capo from 0 to 12."});
  }
  const update = {$set:{chart:chart.trim(), capo, shapes:customShapes(chart.replace(/\r\n/g, "\n"))}};
  if (source !== undefined) update.$unset = {excerpt:""};
  if (source === null) update.$unset.chartSource = "";
  if (source !== undefined && source !== null) {
    if (typeof source !== "string" || source.length > 2048) return res.status(400).json({error:"Invalid chart source."});
    try { update.$set.chartSource = chartUrl(source).href; }
    catch { return res.status(400).json({error:"Invalid chart source."}); }
  }
  const song = await (await db()).collection("fretbook_songs").findOneAndUpdate(
    {id:req.params.id,...activeSong}, update, {returnDocument:"after", projection:{_id:0}}
  );
  if (!song) return res.status(404).json({error:"Song not found."});
  res.json(song);
});
app.use("/api", (req,res) => res.status(404).json({error:"Endpoint not found."}));
app.use("/api", (error, req, res, next) => {
  if (error.status === 400 || error.status === 413) return res.status(error.status).json({error:"Invalid chart request."});
  console.error(error.message);
  const unavailable = error.name === "MongoServerSelectionError";
  res.status(unavailable ? 503 : 500).json({error:unavailable
    ? "Start MongoDB at 127.0.0.1:27017, then retry."
    : "The songbook could not complete the database request."});
});

if (process.argv.includes("--dev")) {
  const {createServer} = await import("vite");
  const vite = await createServer({server:{middlewareMode:true}, appType:"spa"});
  app.use(vite.middlewares);
} else {
  const dist = fileURLToPath(new URL("./dist/", import.meta.url));
  app.use("/assets", express.static(fileURLToPath(new URL("./dist/assets/", import.meta.url)), {fallthrough:false, immutable:true, maxAge:"1y"}));
  app.use(express.static(dist, {index:false, setHeaders:(res,path)=>{ if(path.endsWith("index.html")) res.setHeader("Cache-Control","no-store"); }}));
  app.get("/{*path}", (req,res) => res.set("Cache-Control","no-store").sendFile("index.html", {root:dist}));
}
const port = Number(process.env.PORT || 4173);
app.listen(port, "127.0.0.1", () => console.log(`Fretbook running at http://127.0.0.1:${port}`));









