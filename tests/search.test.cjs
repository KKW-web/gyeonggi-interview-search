// Run: node --test tests/search.test.cjs (from the repository directory).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),z=require('node:zlib'),path=require('node:path');
const root=path.join(__dirname,'..');
const context=vm.createContext({window:{},module:{exports:{}}});
const html=fs.readFileSync(process.env.TEST_HTML || path.join(root,'index.html'),'utf8');
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
const api=context.module.exports;
const read=name=>JSON.parse(z.gunzipSync(fs.readFileSync(path.join(root,name))));
const a=read('catalog-2025-2026-v1.json.gz'),b=read('catalog-2024-v1.json.gz');
const data=api.parseData({...a,records:[...a.records,...b.records]});
test('all existing cases, searchable questions and source pages remain intact',()=>{
 assert.equal(data.records.length,11784);
 assert.equal(data.records.reduce((n,r)=>n+r.questions.length,0),17215);
 assert.equal(new Set(data.records.map(r=>r.id)).size,11784);
 for(const [year,cases,questions] of [[2024,3219,16816],[2025,4115,117],[2026,4450,282]]){
  const records=data.records.filter(r=>r.year===year);
  assert.equal(records.length,cases);assert.equal(records.reduce((n,r)=>n+r.questions.length,0),questions);
  assert(records.every(r=>r.source&&r.page>0));
 }
});
test('university aliases and AND search retain previous results',()=>{
 const search=q=>api.selectRecords(data.records,{},api.getQuery(q));
 assert.equal(search('가천대, 간호학과').length,40);
 const shortIds=new Set(search('가천대, 간호학과').map(r=>r.id));
 assert(search('가천대학교 간호학과').every(r=>shortIds.has(r.id)));
 assert(search('외대').some(r=>r.university.includes('한국외국어')));
 assert.equal(search('존재하지않는검색어987654').length,0);
 assert.equal(api.selectRecords(data.records,{year:'2026'},[]).length,4450);
});
test('normalization remains equivalent on every metadata and question string',()=>{
 for(const r of data.records)for(const text of [r.university,r.department,r.track,...r.questions]){
  assert.equal(api.normalize(text),text.normalize('NFKC').toLocaleLowerCase('ko').replace(/[^\p{L}\p{N}]/gu,''));
 }
});
test('all split OCR preview assets still decompress without changing source text',()=>{
 const files=fs.readdirSync(root).filter(f=>f.startsWith('question-preview-'));
 assert.equal(files.length,17);
 for(const file of files)for(const entries of Object.values(read(file))){
  assert(Array.isArray(entries));assert(entries.every(([page,text])=>Number.isInteger(page)&&typeof text==='string'));
 }
});
test('copy includes source and continuation page',()=>{
 const r=data.records.find(r=>r.questionPages?.some(p=>p!==r.page));
 assert(api.formatRecord(r).includes(r.source));
 assert(api.formatRecord(r).includes(`PDF ${r.questionPages.find(p=>p!==r.page)}쪽`));
});
