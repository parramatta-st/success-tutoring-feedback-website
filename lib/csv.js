
export function parseCSV(text) {
  if (!text) return [];
  const norm = text.replace(/\r\n|\r/g, "\n");
  const rows = [];
  let cell = '', row = [], inQuotes = false;
  for (let i=0;i<norm.length;i++){
    const ch = norm[i], next = norm[i+1];
    if (inQuotes){
      if (ch===`"`){ if (next===`"`){ cell+=`"`; i++; } else { inQuotes=false; } }
      else { cell+=ch; }
    } else {
      if (ch===`"`){ inQuotes=true; }
      else if (ch===','){ row.push(cell); cell=''; }
      else if (ch===`\n`){ row.push(cell); rows.push(row); row=[]; cell=''; }
      else { cell+=ch; }
    }
  }
  if (cell.length>0 || row.length>0){ row.push(cell); rows.push(row); }
  if (!rows.length) return [];
  const header = rows[0].map(h => (h||'').toLowerCase().trim());
  const data = rows.slice(1).filter(r => r.some(c => c && c.length));
  return data.map(r => {
    const obj = {}; for (let i=0;i<header.length;i++) obj[header[i]||`col${i}`] = (r[i]??'').trim(); return obj;
  });
}

export function normalizeStrand(s){ return s ? s.trim().replace(/^the\s+/i,'') : s; }

export function mapContacts(rows){
  return rows.map(r=>{
    const get=(k)=>{ const v=r[k]??r[k.toLowerCase()]??r[k.toUpperCase()]; return typeof v==='string'?v.trim():v; };
    const id=get('id')||'';
    const firstName=get('firstname')||get('first_name')||'';
    const lastName=get('lastname')||get('last_name')||'';
    const parentName=get('parentname')||get('parent_name')||'';
    const parentEmail=get('parentemail')||get('parent_email')||'';
    const yearsRaw=get('years')||'';
    const years=yearsRaw.split(/\s*[|,]\s*/).filter(Boolean);
    const pronouns=get('pronouns')||'';
    const gender=get('gender')||'';
    return { id, firstName, lastName, parentName, parentEmail, years, pronouns, gender };
  }).filter(c => c.parentEmail && c.firstName);
}

export function mapCurriculum(rows){
  return rows.map(r=>{
    const get=(k)=>{ const v=r[k]??r[k.toLowerCase()]??r[k.toUpperCase()]; return typeof v==='string'?v.trim():v; };
    const year=get('year'); const subject=get('subject'); const strandOrig=get('strand'); const strand=normalizeStrand(strandOrig);
    const lesson=get('lesson'); const topic=get('topic');
    const template1=get('template1')||''; const template2=get('template2')||''; const template3=get('template3')||'';
    return { year, subject, strand, strandOrig, lesson, topic, template1, template2, template3 };
  }).filter(r=>r.year && r.subject && r.strand && r.lesson);
}

export function mapTutors(rows){
  return rows.map(r=>{
    const get=(k)=>{ const v=r[k]??r[k.toLowerCase()]??r[k.toUpperCase()]; return typeof v==='string'?v.trim():v; };
    const id=get('id')||'';
    const firstName=get('firstname')||get('first_name')||'';
    const lastName=get('lastname')||get('last_name')||'';
    const name=get('name')||[firstName,lastName].filter(Boolean).join(' ');
    const email=get('email')||get('tutoremail')||'';
    return { id, name, email };
  }).filter(t=>t.name);
}

// Pronouns & tokens
function makeSet(base){ if(base==='she') return {subject:'she',object:'her',possAdj:'her',poss:'hers',refl:'herself',be:'is',have:'has',do:'does'};
  if(base==='he') return {subject:'he',object:'him',possAdj:'his',poss:'his',refl:'himself',be:'is',have:'has',do:'does'};
  return {subject:'they',object:'them',possAdj:'their',poss:'theirs',refl:'themselves',be:'are',have:'have',do:'do'}; }
function makeCustom(base){ return {subject:base,object:base,possAdj:base+`'s`,poss:base+`'s`,refl:base+'self',be:'are',have:'have',do:'do'}; }

export function resolvePronounSet(pronounsRaw, genderRaw){
  const norm=s=>(s||'').trim().toLowerCase(); let p=norm(pronounsRaw); const g=norm(genderRaw);
  if(!p){ if(['male','m','boy','man'].includes(g)) p='he/him'; else if(['female','f','girl','woman','lady'].includes(g)) p='she/her'; }
  if(!p) p='they/them'; const primary=p.split(/[\s,;/]+/).filter(Boolean)[0];
  if(['she','he','they'].includes(primary)) return makeSet(primary); return makeCustom(primary);
}

function capFirst(s){ return s? s[0].toUpperCase()+s.slice(1):s; }
export function replaceTokenAll(text, token, value){
  return (text||'').replaceAll(`{${token}}`, value).replaceAll(`{${capFirst(token)}}`, capFirst(value));
}
export function applySubstitutions(template,{name,topic,pronounSet}){
  let out=template||''; if(!out) return out; const p=pronounSet||makeSet('they');
  out=replaceTokenAll(out,'name',name||''); out=replaceTokenAll(out,'topic',topic||'');
  out=replaceTokenAll(out,'they',p.subject); out=replaceTokenAll(out,'them',p.object);
  out=replaceTokenAll(out,'their',p.possAdj); out=replaceTokenAll(out,'theirs',p.poss); out=replaceTokenAll(out,'themself',p.refl);
  out=replaceTokenAll(out,'is_are',p.be); out=replaceTokenAll(out,'has_have',p.have); out=replaceTokenAll(out,'does_do',p.do);
  return out;
}
