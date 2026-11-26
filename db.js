import { MongoClient } from "mongodb";
import { catalog, chords, demo } from "./data.js";

export const uri = "mongodb://127.0.0.1:27017/guitar";
export function mongo() {
  return new MongoClient(uri, { serverSelectionTimeoutMS: 2500 });
}

export async function seed(db) {
  const songs = db.collection("fretbook_songs");
  const diagrams = db.collection("fretbook_chords");
  const existing = await db.collection("songs").find(
    {title:{$in:catalog.map(song=>song.title)}, chart:{$type:"string", $ne:""}},
    {projection:{_id:0, title:1, chart:1, capo:1, source:1, tuning:1, excerpt:1}}
  ).toArray();
  const byTitle = new Map(existing.map(song=>[song.title,song]));
  const seededSongs = catalog.map(entry => {
    const prior = byTitle.get(entry.title);
    if (!prior) return entry;
    return {
      ...entry,
      chart:prior.chart.replace(/^\[(Practice|Intro|Verse(?: \d+)?|Pre-Chorus|Chorus|Transition|Bridge|Outro)\][ \t]*$/gim, "{comment: $1}"),
      capo:Number.isInteger(prior.capo) && prior.capo>=0 && prior.capo<=12 ? prior.capo : entry.capo,
      tuning:typeof prior.tuning==="string" ? prior.tuning : undefined,
      excerpt:Boolean(prior.excerpt),
      chartSource:typeof prior.source==="string" && /^https:\/\//.test(prior.source) ? prior.source : undefined,
    };
  });
  await Promise.all([songs.createIndex({id:1}, {unique:true}), diagrams.createIndex({name:1}, {unique:true})]);
  await Promise.all([
    songs.bulkWrite([demo, ...seededSongs].map(song => ({
      updateOne: {filter:{id:song.id}, update:{$setOnInsert:song}, upsert:true}
    })), {ordered:false}),
    diagrams.bulkWrite(chords.map(chord => ({
      updateOne: {filter:{name:chord.name}, update:{$setOnInsert:chord}, upsert:true}
    })), {ordered:false})
  ]);
}


