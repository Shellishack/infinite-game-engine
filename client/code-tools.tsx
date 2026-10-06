import {engineFetch} from './connection';
import {useState} from 'react';

export function CodeTools({world,info,token,host,act,diagnostics}:{world:any;info:any;token:string;host:boolean;act:(a:any)=>void;diagnostics?:any}){
 const [kind,setKind]=useState('behavior'),[target,setTarget]=useState(''),[prompt,setPrompt]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const agents=world.state.entities.filter((e:any)=>(info.agentKinds||[]).includes(e.kind)),modules=world.ruleModules||info.logicModules||[];
 async function request(path:string,input:any){setBusy(true);setError('');try{const response=await engineFetch('/api/code/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({worldId:world.id,token,...input})});const result=await response.json();if(!response.ok)throw Error(result.error);}catch(e:any){setError(e.message);}finally{setBusy(false);}}
 return <><h2>Rules and agents</h2><p>Rules revision {world.rulesVersion}. Your client runs the same rules as the host and reconciles shared progress.</p>
  {diagnostics&&<p className="small">Local simulation: {diagnostics.executions} updates · {diagnostics.pending} actions awaiting authority</p>}
  <h3>Compiled game actions</h3><div className="panel-actions">{modules.flatMap((m:any)=>m.actions.map((action:string)=><button key={action} onClick={()=>act({kind:action})}>{action.replace(':',' · ')}</button>))}</div>
  <h3>Request a change</h3><p className="small">Agent code can request legal intentions. Rule extensions are compiled, tested, and staged for the host to review before activation.</p>
  <label>Change type<select aria-label="Change type" value={kind} onChange={e=>setKind(e.target.value)}><option value="behavior">Individual agent behavior</option><option value="rules">Versioned rule extension</option></select></label>
  {kind==='behavior'&&<label>Agent<select aria-label="Agent" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select an agent</option>{agents.map((e:any)=><option key={e.id} value={e.id}>{e.name||e.kind} · {e.region}</option>)}</select></label>}
  <label>Desired behavior or mechanic<textarea aria-label="Desired behavior or mechanic" value={prompt} maxLength={2000} onChange={e=>setPrompt(e.target.value)}/></label>
  <button disabled={busy||!host||!world.settings.generationEnabled||!info.capabilities.includes(kind==='rules'?'logic':'behavior')||prompt.trim().length<8||(kind==='behavior'&&!target)} onClick={()=>request('submit',{kind,target,prompt})}>Generate and validate preview</button>
  <p className="small">Harness capabilities: {info.capabilities.join(', ')||'No live harness connected'}. Existing game rules continue during generation.</p>
  {Object.values(world.codeJobs||{}).map((job:any)=>{const preview=world.codePreviews?.[job.id];return <section key={job.id}><strong>{job.kind} · {job.target} · {job.status}</strong>{job.error&&<p role="alert">{job.error}</p>}{preview&&<><p>{preview.kind==='rules'?`Activate revision ${preview.nextVersion}; ${preview.verification.scenarios} validation scenarios passed.`:'Behavior passed the game’s intention validator.'}</p><details><summary>Review compiled source and permissions</summary><pre style={{whiteSpace:'pre-wrap',maxHeight:240,overflow:'auto'}}>{preview.kind==='behavior'?preview.code.source:JSON.stringify(preview.modules.map((m:any)=>({id:m.id,actions:m.actions,policy:m.policy,source:m.code.source})),null,2)}</pre></details><button disabled={!host||busy} onClick={()=>request('command',{kind:'accept',id:job.id})}>Accept this preview</button></>}{['queued','running','preview'].includes(job.status)&&<button disabled={!host||busy} onClick={()=>request('command',{kind:'cancel',id:job.id})}>Cancel</button>}</section>;})}
  <button disabled={!host||busy||world.rulesVersion<=1} onClick={()=>request('command',{kind:'rollback'})}>Restore prior rule modules</button>
  {error&&<p role="alert">{error}</p>}
 </>;
}
