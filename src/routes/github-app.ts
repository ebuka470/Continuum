import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { config } from '../config.js';
import { authPreHandler } from '../plugins/auth.js';
import { authenticateAccessToken } from '../lib/supabase.js';
import { githubAppConfigured } from '../services/github-app.js';

type State = { workspaceId:string; userId:string; accessToken:string; expiresAt:number };
const key=()=>createHash('sha256').update(config.IDEMPOTENCY_SECRET+':github-app-install-state:v1').digest();
function seal(value:State) {
  const iv=randomBytes(12); const cipher=createCipheriv('aes-256-gcm',key(),iv);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
}
function open(value:string):State|null {
  try {
    const raw=Buffer.from(value,'base64url'); if(raw.length<29)return null;
    const decipher=createDecipheriv('aes-256-gcm',key(),raw.subarray(0,12));
    decipher.setAuthTag(raw.subarray(12,28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString('utf8')) as State;
  } catch { return null; }
}
function redirect(reply:FastifyReply,ok:boolean) {
  const url=new URL('continuum://github-app/callback'); url.searchParams.set('github_app_install',ok?'success':'error');
  return reply.code(302).header('Location',url.toString()).send();
}
export async function githubAppRoutes(app:FastifyInstance) {
  app.post('/api/connections/github-app/install', {preHandler:authPreHandler}, async(request,reply)=>{
    if(!githubAppConfigured())return reply.code(503).send({error:'github_app_not_configured',message:'GitHub App settings are not configured yet.'});
    const body=z.object({workspace_id:z.string().uuid()}).safeParse(request.body);
    if(!body.success)return reply.code(400).send({error:'validation_error'});
    const {client,user}=request.auth!;
    const {data:workspace,error}=await client.from('workspaces').select('id').eq('id',body.data.workspace_id).maybeSingle();
    if(error||!workspace)return reply.code(404).send({error:'workspace_not_found'});
    const state=seal({workspaceId:body.data.workspace_id,userId:user.id,accessToken:request.headers.authorization!.slice(7),expiresAt:Date.now()+10*60*1000});
    const url=new URL('https://github.com/apps/'+encodeURIComponent(config.GITHUB_APP_SLUG)+'/installations/new');
    url.searchParams.set('state',state);
    return {installation_url:url.toString()};
  });

  app.get('/api/connections/github-app/callback',async(request,reply)=>{
    const query=request.query as {state?:string;installation_id?:string;setup_action?:string};
    const saved=query.state?open(query.state):null;
    if(!saved||saved.expiresAt<Date.now()||!/^\d+$/.test(query.installation_id||''))return redirect(reply,false);
    try {
      const auth=await authenticateAccessToken(saved.accessToken);
      if(!auth||auth.user.id!==saved.userId)throw new Error('Session expired.');
      const client=createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY,{
        auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:'Bearer '+saved.accessToken}}
      });
      const installationId=Number(query.installation_id);
      if(query.setup_action==='install' || query.setup_action==='update') {
        const token=await import('../services/github-app.js').then(m=>m.createInstallationToken(installationId));
        const response=await fetch('https://api.github.com/installation/repositories?per_page=1',{
          headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Continuum'},
          signal:AbortSignal.timeout(10000)
        });
        if(!response.ok)throw new Error('Could not verify GitHub App installation.');
        const info=await response.json() as {repositories?:Array<{owner?:{login?:string;type?:string}}>};
        const {error}=await client.from('github_app_installations').upsert({
          workspace_id:saved.workspaceId,user_id:saved.userId,installation_id:installationId,
          account_login:info.repositories?.[0]?.owner?.login||'GitHub account',account_type:info.repositories?.[0]?.owner?.type||'User',
          repository_selection:'selected',installed_at:new Date().toISOString()
        },{onConflict:'workspace_id,user_id'});
        if(error)throw new Error('Could not save GitHub App installation.');
      } else if(query.setup_action==='delete') {
        await client.from('github_app_installations').delete().eq('workspace_id',saved.workspaceId).eq('user_id',saved.userId).eq('installation_id',installationId);
      } else throw new Error('Unknown GitHub App setup action.');
      return redirect(reply,true);
    } catch(error) {
      request.log.warn({err:error instanceof Error?error.message:'GitHub App callback failed'},'GitHub App installation callback failed');
      return redirect(reply,false);
    }
  });
}
