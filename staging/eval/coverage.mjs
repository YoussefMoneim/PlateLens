import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const {lookup}=await import(pathToFileURL(resolve(process.env.DIST,"tools.mjs")));
const report=[];
for(const split of ["dev","holdout"]){
 const groups=new Map();
 const raw=await readFile(new URL("./"+split+".jsonl",import.meta.url),"utf8");
 for(const row of raw.trim().split("\n").map(JSON.parse)){
  const terms=[...new Set((row.ingredients||[]).map(s=>s.trim().toLowerCase()))];
  const missing=terms.filter(name=>!lookup(name).length);
  const stats=groups.get(row.variant)||{total:0,misses:[]};
  stats.total+=terms.length;
  stats.misses.push(...missing);
  groups.set(row.variant,stats);
  report.push({split,id:row.id,variant:row.variant,terms:terms.length,unmatched:missing});
 }
 for(const [name,x] of groups)console.log(split,name,x.total-x.misses.length,"/",x.total,x.misses);
}
await writeFile(new URL("./coverage.json",import.meta.url),JSON.stringify(report,null,2)+"\n");
