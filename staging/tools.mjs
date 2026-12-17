import records from "./records.json" with {type:"json"};
const {foods,aliases} = records;
export function requireInput(ok) {
  if (!ok) throw new TypeError("Check the synthetic question, ingredient names and portions.");
}
export const label = (s,n=64) => typeof s==="string" && s.trim().length>0 && s.length<=n && !/[\x00-\x08<>@]/.test(s);
const clean = s=>s.trim().toLowerCase().replace(/\s+/g," ");
const terms = s=>[...new Set(clean(s).match(/[a-z0-9]+/g)||[])].map(w=>w.length>3?w.replace(/s$/,""):w);
export function lookup(name){
  requireInput(label(name));
  const key=clean(name), words=terms(key);
  if(!words.length) return [];
  const first=Object.hasOwn(aliases,key)?aliases[key]:null;
  const groups=words.map(w=>records.index[w]||[]).sort((a,b)=>a.length-b.length);
  const ids=groups[0].filter(i=>groups.every(g=>g.includes(i)));
  ids.sort((a,b)=>foods[a].description.length-foods[b].description.length || a-b);
  if(first) ids.unshift(first);
  return [...new Set(ids)].slice(0,6).map(i=>foods[i]);
}
export function turn(t){
  requireInput(["none","vegetarian","vegan"].includes(t.diet) && label(t.question,600) &&
    (t.dish===""||label(t.dish,100)) && Array.isArray(t.items) && t.items.length<=16 &&
    Array.isArray(t.history) && t.history.length<=4);
  const items=t.items.map(({name,id,grams,review="pending"})=>{
    requireInput(["pending","confirmed","unsure"].includes(review));
    requireInput(label(name) && (id===null||lookup(name).some(row=>row.id===id)) &&
      (grams===null||Number.isFinite(grams)&&grams>0&&grams<=3000));
    return {name:clean(name),id,grams,review};
  });
  const previous=t.history.map(({question,answer})=>{
    requireInput(label(question,600)&&label(answer,1200));
    return {question:question.slice(0,300),answer:answer.slice(0,350)};
  });
  return {dish:t.dish,items,previous,question:t.question,preference:t.diet};
}
export function measure(items){
  const pending=items.filter(i=>i.review!=="confirmed" && i.review!=="unsure").map(i=>i.name);
  if(pending.length)return {pending};
  const excluded=items.filter(i=>i.review==="unsure").map(i=>i.name);
  items=items.filter(i=>i.review==="confirmed");
  const missing=items.filter(i=>!i.grams||!i.id).map(i=>i.name);
  if(!items.length||missing.length) return {missing:missing.length?missing:["at least one confirmed ingredient"]};
  const totals={};
  for(const k of ["kcal","protein","fat","carbs"])
    totals[k]=Number(items.reduce((s,i)=>s+foods[i.id][k]*i.grams/100,0).toFixed(1));
  return {totals,excluded,sources:items.map(i=>({...i,description:foods[i.id].description}))};
}
export function conflict(name,diet){
  return diet!=="none" && (/\b(chicken|pork|beef|steak|fish|salmon|tuna|shrimp|prawn|bacon|lamb|meat|duck|ham|crab|seafood|turkey|anchovy|gelatin|poultry|sausage|sardine|shellfish|goose|mutton|veal|lobster|oyster|clam|mussel)s?\b/i.test(name) ||
    diet==="vegan" && /\b(egg|milk|yogurt|yoghurt|cheese|butter|cream|dairy|honey|ghee|whey|mozzarella|cheddar|feta|mayonnaise)s?\b/i.test(name));
}
function named(q){
  let rest=clean(q), names=[];
  for(const key of Object.keys(aliases).sort((a,b)=>b.length-a.length)){
    const pattern=new RegExp("\\b"+key+"\\b","g");
    if(rest.match(pattern)){names.push(key);rest=rest.replace(pattern," ");}
  }
  return names;
}
export function options(t){
  const direct=named(t.question);
  if(direct.length || !/\b(them|those|these|the options)\b/i.test(t.question))return direct;
  return t.previous.slice().reverse().map(p=>named(p.question)).find(xs=>xs.length>1)||[];
}
export function check(t,names){
  const checked=[...new Set([...names,...t.items.map(i=>i.name)])];
  return {checked,flagged:checked.filter(s=>conflict(s,t.preference)),limits:"Common terms only. Verify sauces and hidden ingredients."};
}
export function compare(t,names){
  const per_100g=[],excluded=[],unmatched=[];
  for(const food of new Set(names.length?names:t.items.map(i=>i.name))){
    const id=t.items.find(i=>i.name===food)?.id || (Object.hasOwn(aliases,food)?aliases[food]:null);
    if(conflict(food,t.preference)||id&&conflict(foods[id].description,t.preference))excluded.push(food);
    else if(id)per_100g.push({food,...foods[id]});
    else unmatched.push(food);
  }
  const result={per_100g,excluded,unmatched};
  if(per_100g.length && /protein/i.test(t.question)){
    const ranked=per_100g.filter(r=>r.kcal>0).sort((a,b)=>b.protein/b.kcal-a.protein/a.kcal);
    if(ranked.length){result.ranked=ranked.map(r=>r.food);result.protein_density_leader=ranked[0].food;}
  }
  return result;
}
