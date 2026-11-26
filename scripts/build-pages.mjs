import {copyFile,mkdir,readFile,readdir} from "node:fs/promises";
import {build} from "vite";

const required=["fretbook_songs","fretbook_chords","fretbook_library"];
const source=new URL("../data/mongodb/",import.meta.url);
const files=(await readdir(source)).filter(name=>name.endsWith(".json"));
for(const name of required) {
  if(!files.includes(name+".json")) throw new Error("Missing MongoDB export for "+name);
}
for(const name of files) {
  if(!Array.isArray(JSON.parse(await readFile(new URL(name,source),"utf8")))) {
    throw new Error(name+" must contain an array of MongoDB documents.");
  }
}
await build({base:"./",mode:"pages",build:{outDir:"dist-pages"}});
const target=new URL("../dist-pages/data/mongodb/",import.meta.url);
await mkdir(target,{recursive:true});
for(const name of required) {
  await copyFile(new URL(name+".json",source),new URL(name+".json",target));
}
