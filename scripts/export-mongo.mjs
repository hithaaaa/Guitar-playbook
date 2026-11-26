import {mkdir,writeFile} from "node:fs/promises";
import {BSON} from "mongodb";
import {mongo} from "../db.js";

const directory=new URL("../data/mongodb/",import.meta.url);
const client=mongo();
try {
  const db=client.db();
  await mkdir(directory,{recursive:true});
  for(const {name,type} of await db.listCollections().toArray()) {
    if(type!=="collection" || name.startsWith("system.")) continue;
    const records=await db.collection(name).find().sort({_id:1}).toArray();
    const file=new URL(encodeURIComponent(name)+".json",directory);
    await writeFile(file,BSON.EJSON.stringify(records,null,2)+"\n","utf8");
    console.log(`Exported ${records.length} records from ${name}.`);
  }
} finally {
  await client.close();
}
