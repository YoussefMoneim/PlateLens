import {chromium} from 'playwright';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validPhoto} from '../jpeg.mjs';
import assert from 'node:assert/strict';
const base='https://platelens-staging.platelens-dist.workers.dev';
const dir='.cache/region';
const hash=b=>createHash('sha256').update(b).digest('hex');
const set=JSON.parse(await readFile('staging/eval/manifest.json','utf8'));
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.route('**/*',route=>{
   const r=route.request();
   if(r.method()!=='GET'||new URL(r.url()).origin!==base)return route.abort();
   return route.continue();
 });
 await page.addInitScript(()=>{const make=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.previewBlob=blob;return make(blob)};});
 await page.goto(base);
 const rows=[];
 for(const {id,sha256} of set){
  const buffer=await readFile(dir+'/'+id+'.jpg');
  assert.equal(hash(buffer),sha256);
  await page.setInputFiles('#file',{name:'photo.jpg',mimeType:'image/jpeg',buffer});
  await page.waitForSelector('#image');
  const data=await page.evaluate(async()=>{
   const blob=window.previewBlob;
   return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)});
  });
  const jpg=Buffer.from(data,'base64');
  assert(validPhoto(jpg));
  await writeFile(dir+'/'+id+'.bin',jpg);
  rows.push({id,sha256:hash(jpg),bytes:jpg.length});
  await page.click('#removePhoto');
 }
 await writeFile(dir+'/pixels.json',JSON.stringify(rows,null,2));
 console.log('Prepared',rows.length,'validated preview JPEGs. No POSTs.');
}finally{await browser.close()}
