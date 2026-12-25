import type { FastifyInstance } from 'fastify';

export async function testHarnessRoutes(app: FastifyInstance) {
  app.get('/_phase1-test', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    reply.header('content-security-policy', `default-src 'self'; script-src 'self' 'unsafe-inline' https://esm.sh; connect-src 'self' https://zvpnedbwvgdscoxnsqtu.supabase.co; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`);
    reply.type('text/html; charset=utf-8');
    return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continuum Phase 1 test</title>
<style>body{font:16px system-ui;max-width:680px;margin:32px auto;padding:0 16px;background:#101418;color:#edf2f7}input,button{font:inherit;padding:12px;margin:6px 0;width:100%;box-sizing:border-box;border-radius:8px}input{background:#202a33;color:white;border:1px solid #52606d}button{background:#8ab4f8;border:0;color:#101418;font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#202a33;padding:12px;border-radius:8px}.note{color:#b8c6d3}</style></head>
<body><h1>Continuum — Phase 1 verification</h1>
<p class="note">Temporary test utility. Credentials are sent directly to Supabase Auth. They are not sent to Continuum's API or stored by this page. Use only the test account. The page signs out when finished.</p>
<label>Email <input id="email" type="email" autocomplete="username"></label>
<label>Password <input id="password" type="password" autocomplete="current-password"></label>
<button id="run">Sign in and run tests</button><pre id="out">Waiting.</pre>
<script type="module">
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://zvpnedbwvgdscoxnsqtu.supabase.co','sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme',{auth:{persistSession:false,autoRefreshToken:false}});
const out=document.querySelector('#out');
const log=(s)=>{out.textContent+= '\\n'+s};
async function api(path,token,method='GET',body){
 const r=await fetch(path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json().catch(()=>({}));
 if(!r.ok) throw new Error(path+' → HTTP '+r.status+' '+JSON.stringify(data));
 return data;
}
document.querySelector('#run').onclick=async()=>{
 const button=document.querySelector('#run');button.disabled=true;out.textContent='Signing in…';
 let workspaceId,decisionId;
 try{
  const {data,error}=await supabase.auth.signInWithPassword({email:document.querySelector('#email').value,password:document.querySelector('#password').value});
  if(error) throw error;
  const token=data.session.access_token;log('PASS: Supabase sign-in');
  const authContext=await api('/api/auth-context',token);log('AUTH CONTEXT: '+JSON.stringify(authContext));
  const ws=await api('/api/workspaces',token,'POST',{name:'Continuum Phase 1 Verification',description:'Temporary verification workspace',goal:'Validate Phase 1 API lifecycle'});
  workspaceId=ws.workspace.id;log('PASS: workspace created ('+workspaceId+')');
  const d=await api('/api/workspaces/'+workspaceId+'/decisions',token,'POST',{title:'Phase 1 verification decision',description:'Temporary test record',category:'verification',reason:'Created by the Phase 1 test harness'});
  decisionId=d.decision.id;log('PASS: proposed decision created ('+decisionId+')');
  await api('/api/decisions/'+decisionId+'/confirm',token,'POST',{});log('PASS: decision confirmed');
  const pack=await api('/api/context/pack',token,'POST',{workspace_id:workspaceId,task:'Verify current project decisions and implementation state',target_platform:'generic',max_items:10});
  log('PASS: context pack generated ('+pack.context_pack.id+')');
  const state=await api('/api/workspaces/'+workspaceId+'/state',token);log('PASS: workspace state read; decisions='+state.decisions.length);
  log('RESULT: authenticated smoke tests passed. Test workspace and decision remain for inspection; delete them from the app when ready.');
 }catch(e){log('FAIL: '+(e?.message||String(e)));log('If a workspace was created, its ID is '+(workspaceId||'not available')+'.')}
 finally{await supabase.auth.signOut();log('Signed out.');button.disabled=false;}
};
</script></body></html>`;
  });
}
