// Bind the Pages Function to a D1 database named DB. Apply schema.sql first.
function reply(status, value = {}) {
  return Response.json(value, {status, headers: {'Cache-Control':'private, no-store'}});
}
async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('');
}
export async function onRequest({request,env}) {
  const db=env.DB;
  if (!db) return reply(503);
  const auth=request.headers.get('Authorization') || '';
  if (!/^Bearer [0-9a-f]{64}$/.test(auth)) return reply(403);
  const origin=request.headers.get('Origin');
  if (origin && origin!==new URL(request.url).origin) return reply(403);
  const id=await digest(auth);
  if (request.method==='GET') {
    const n=new URL(request.url).searchParams.get('previous') || '0';
    if (!/^[012]$/.test(n)) return reply(400);
    const row=await db.prepare('SELECT rev,data FROM copies WHERE id=? ORDER BY rev DESC LIMIT 1 OFFSET ?').bind(id,Number(n)).first();
    return reply(200,row || {rev:0,data:null});
  }
  if(request.method!=='POST')return reply(405);
  const expected=request.headers.get('If-Match');
  if(!/^(0|[1-9][0-9]{0,9})$/.test(expected || ''))return reply(400);
  const length=Number(request.headers.get('Content-Length'));
  if(length<40 || length>1800000)return reply(413);
  const data=await request.text();
  if(data.length!==length || data.length%4 || /[^A-Za-z0-9+/=]/.test(data))return reply(400);
  // Limit anonymous writes per network address without retaining the address.
  const day=Math.floor(Date.now()/86400000);
  const bucket=await digest(day+':'+(request.headers.get('CF-Connecting-IP') || 'local'));
  const quota=await db.prepare(`INSERT INTO limits VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<500 RETURNING count`).bind(bucket,day).first();
  if(!quota)return reply(429);
  if(quota.count===1)await db.prepare('DELETE FROM limits WHERE day<?').bind(day).run();
  const next=Number(expected)+1;
  const result=await db.prepare(`INSERT INTO copies(id,rev,data)
    SELECT ?,?,? WHERE COALESCE((SELECT MAX(rev) FROM copies WHERE id=?),0)=?`)
    .bind(id,next,data,id,Number(expected)).run();
  return result.meta.changes ? reply(200,{rev:next}) : reply(409);
}
