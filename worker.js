const kinds=new Set(['finance','inventory','approval','bugs','api']);
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export default {async fetch(req,env){const u=new URL(req.url);if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
try{if(u.pathname==='/api/health'){await env.DB.prepare('SELECT 1').first();return json({ok:true,database:'connected'})}
const m=u.pathname.match(/^\/api\/records\/(finance|inventory|approval|bugs|api)(?:\/([0-9a-f-]{36}))?$/);if(!m)return json({error:'Not found'},404);
if(req.method!=='GET'&&req.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);
let sid=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)demo_session=([0-9a-f-]{36})(?:;|$)/)?.[1];if(!sid)sid=crypto.randomUUID();
const headers={'Set-Cookie':'demo_session='+sid+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400'};
await env.DB.prepare('CREATE TABLE IF NOT EXISTS demo_records (id TEXT PRIMARY KEY, session TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL)').run();
await env.DB.prepare('CREATE INDEX IF NOT EXISTS demo_session_kind ON demo_records(session,kind)').run();
const [,kind,id]=m;
if(req.method==='GET'&&!id){const result=await env.DB.prepare('SELECT id,title,amount,status FROM demo_records WHERE session=? AND kind=? ORDER BY created DESC LIMIT 100').bind(sid,kind).all();return json(result.results,200,headers)}
if(req.method==='DELETE'&&id){const result=await env.DB.prepare('DELETE FROM demo_records WHERE session=? AND kind=? AND id=?').bind(sid,kind,id).run();return json({ok:!!result.meta.changes},result.meta.changes?200:404,headers)}
if((req.method==='POST'&&!id)||(req.method==='PUT'&&id)){if(Number(req.headers.get('Content-Length')||0)>4096)return json({error:'Too large'},413,headers);const raw=await req.text();if(raw.length>4096)return json({error:'Too large'},413,headers);let b;try{b=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400,headers)}
const title=typeof b?.title==='string'?b.title.trim():'';const amount=b?.amount;const status=b?.status;const allowed={finance:['Income','Expense'],inventory:['Active','Inactive'],approval:['Pending','Approved','Rejected'],bugs:['Open','In progress','Resolved'],api:['Active','Inactive']}[kind];
if(!title||title.length>120||typeof amount!=='number'||!Number.isFinite(amount)||amount<0||amount>100000000||!allowed.includes(status)||(kind==='inventory'&&!Number.isInteger(amount)))return json({error:'Invalid input'},400,headers);
if(id){const result=await env.DB.prepare('UPDATE demo_records SET title=?,amount=?,status=? WHERE session=? AND kind=? AND id=?').bind(title,amount,status,sid,kind,id).run();return json({ok:!!result.meta.changes},result.meta.changes?200:404,headers)}
const result=await env.DB.prepare('INSERT INTO demo_records SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM demo_records WHERE session=? AND kind=?)<100').bind(crypto.randomUUID(),sid,kind,title,amount,status,Date.now(),sid,kind).run();return json({ok:!!result.meta.changes},result.meta.changes?201:429,headers)}
return json({error:'Method not allowed'},405,headers)
}catch{return json({error:'Service unavailable'},503)}}};