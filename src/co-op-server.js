import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { createWorldRuntime, requireRule } from './core.js';
import { createSqliteStore } from './sqlite-store.js';
import { createJobManager, createProcessHarness } from './jobs.js';
import { createCommunityRuntime } from './community-runtime.js';
import {createCodeJobs} from './code-jobs.js';
import {runBrowserVerification} from './verification.js';
import express from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {matchesAccessKey,originAllowed,canonicalOrigins} from './server-security.js';
import {createLocalGenerationService} from './local-generation.js';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
async function body(req,limit=16384) { requireRule(req.body&&typeof req.body==='object'&&!Array.isArray(req.body),'JSON object required');requireRule(Buffer.byteLength(JSON.stringify(req.body))<=limit,'Request too large');return req.body; }

export function createCoopServer({ definition, root, publicDir, resourceDir=join(root,'resources'),verifyPublications=true,port = 8793, host = '127.0.0.1',accessKey='',allowedOrigins=[],trustProxy=false,maxConnections=128,harness = createProcessHarness(),libraryRoot=process.env.INFINITE_COMMUNITY_DIRECTORY||resolve(import.meta.dirname,'../.community'),communityUrl=process.env.INFINITE_COMMUNITY_URL,communityPublishToken=process.env.INFINITE_COMMUNITY_PUBLISH_TOKEN,clientConfig }) {
  allowedOrigins=canonicalOrigins(allowedOrigins);requireRule(!accessKey||accessKey.length>=24,'Server access key must be at least 24 characters');
  const store = createSqliteStore(root), runtime = createWorldRuntime({ definition, store });
  const verifyCandidate=verifyPublications&&definition.verificationProfile?input=>runBrowserVerification({projectDir:definition.projectDir,definition,resourceDir,...input}):null;
  const community=createCommunityRuntime({runtime,root,publicDir,libraryRoot,remoteUrl:communityUrl,publishToken:communityPublishToken,verifyCandidate});
  const jobs=createJobManager({runtime,harness,root,community,resourceDir,verifyCandidate});
  const codeJobs=createCodeJobs({runtime,harness,verifyCandidate});
  const localGenerate=createLocalGenerationService({definition,harness,verifyCandidate});
  const sockets = new Map();
  const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  const app=express();app.disable('x-powered-by');app.set('trust proxy',trustProxy);
  app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'},contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'wasm-unsafe-eval'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'blob:','data:','http:','https:'],mediaSrc:["'self'",'blob:','data:'],connectSrc:["'self'",'blob:','http:','https:','ws:','wss:'],workerSrc:["'self'",'blob:'],upgradeInsecureRequests:null}}}));
  app.use((req,res,next)=>{if(!originAllowed(req.headers.origin,req.headers.host,allowedOrigins))return res.status(403).json({error:'Origin not allowed'});if(req.headers.origin){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}if(req.method==='OPTIONS')return res.sendStatus(204);next();});
  app.get('/healthz',(_req,res)=>res.json({status:'ok',game:definition.id}));
  app.use('/api',rateLimit({windowMs:60000,limit:120,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many API requests'}}));
  app.use((req,res,next)=>{if((req.path.startsWith('/api/')||req.path.startsWith('/resources/'))&&!matchesAccessKey(req.headers.authorization?.replace(/^Bearer /,''),accessKey))return res.status(401).json({error:'Server access key required'});if(req.method==='POST'&&!req.is('application/json'))return res.status(415).json({error:'Use application/json'});next();});
  app.use('/api/community',express.json({limit:'48mb',strict:true}));app.use(express.json({limit:'16kb',strict:true}));
  app.use(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if(url.pathname==='/infinite-client-config.js' && clientConfig){requireRule(matchesAccessKey(req.headers.authorization?.replace(/^Bearer /,''),accessKey),'Server access key required');res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end('window.INFINITE_ENGINE_CONFIG='+JSON.stringify({...clientConfig,defaultUrl:`http://${req.headers.host}`}).replaceAll('<','\\u003c')+';');}
      if(url.pathname==='/api/local-generation'&&req.method==='POST'){const controller=new AbortController();res.once('close',()=>{if(!res.writableEnded)controller.abort();});return send(res,200,await localGenerate(await body(req),{signal:controller.signal}));}
      if (url.pathname === '/api/info') return send(res, 200, { id: definition.id, name: definition.name, defaultView: definition.defaultView, supportedViews: definition.supportedViews, capabilities: jobs.capabilities, catalog: definition.catalog, assets: definition.assets,gameplayHash:definition.gameplay?.hash,contentContract:definition.contentContract,community:{location:community.location},logicModules:definition.logicModules||[],agentKinds:definition.adapter.agentKinds||[],codeApiVersion:1,simulationStep:definition.simulationStep||.1 });
      if(url.pathname==='/api/code/submit'&&req.method==='POST'){const input=await body(req);const result=codeJobs.submit(input.worldId,input.token,input);broadcast(input.worldId);return send(res,202,result);}
      if(url.pathname==='/api/code/command'&&req.method==='POST'){const input=await body(req);codeJobs.command(input.worldId,input.token,input);broadcast(input.worldId);return send(res,200,{status:'ok'});}
      if(url.pathname==='/api/community/catalog'&&req.method==='GET')return send(res,200,await community.list(url.searchParams.get('q')||''));
      const communityPackage=url.pathname.match(/^\/api\/community\/packages\/([a-f0-9]{64})$/);if(communityPackage&&req.method==='GET')return send(res,200,await community.fetchBundle(communityPackage[1]));
      if(url.pathname.startsWith('/api/community/')&&req.method==='POST'){const input=await body(req,48*1024*1024);const {worldId,token}=input;let result;
        if(url.pathname==='/api/community/preview')result=await community.preview(worldId,token,input.packageId);
        else if(url.pathname==='/api/community/import')result=await community.importPackage(worldId,token,input.packageId,input.targetChunk);
        else if(url.pathname==='/api/community/export')result=await community.exportPackage(worldId,token,input.chunkId,input.metadata,{includeMedia:input.includeMedia!==false,includeNotes:!!input.includeNotes});
        else if(url.pathname==='/api/community/publish')result=await community.publish(worldId,token,input.bundle);
        else if(url.pathname==='/api/community/upload')result=await community.uploadFile(worldId,token,input.bundle);
        else throw new Error('Community endpoint not found');if(worldId)broadcast(worldId);return send(res,200,result);
      }
      if (url.pathname === '/api/worlds' && req.method === 'POST') { const input = await body(req), world = runtime.create(input.seed), player = runtime.join(world.id, input.name || 'Host'); return send(res, 201, { worldId: world.id, playerId: player.id, token: player.token }); }
      if (url.pathname === '/api/join' && req.method === 'POST') { const input = await body(req), player = runtime.join(input.worldId, input.name, input.token); return send(res, 200, { worldId: input.worldId, playerId: player.id, token: player.token }); }
      if (url.pathname.startsWith('/resources/')) { const name = url.pathname.slice(11), bytes = await jobs.resource(name); res.writeHead(200, { 'Content-Type': mime[extname(name)], 'Cache-Control': 'public,max-age=31536000,immutable', 'X-Content-Type-Options': 'nosniff' }); return res.end(bytes); }
      if (req.method !== 'GET') return send(res, 404, { error: 'Not found' });
      const rootPath = resolve(publicDir), path = resolve(rootPath, `.${decodeURIComponent(url.pathname === '/' || url.pathname === '/community' ? '/index.html' : url.pathname)}`);
      requireRule(path.startsWith(rootPath + sep), 'Invalid path');
      let file; try { file = await readFile(path); } catch { return send(res, 404, { error: 'Build the client with npm run build first.' }); }
      if(clientConfig&&extname(path)==='.html')file=Buffer.from(file.toString().replace('</head>','<script src="/infinite-client-config.js"></script></head>'));
      res.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' }); res.end(file);
    } catch (error) { send(res, 400, { error: error.message }); }
  });
  app.use((error,_req,res,_next)=>res.status(error.type==='entity.too.large'?413:400).json({error:error.type==='entity.too.large'?'Request too large':'Invalid JSON request'}));
  const server = createServer(app);server.requestTimeout=30000;server.headersTimeout=15000;
  const ws = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  server.on('upgrade', (req, socket, head) => {
    try { requireRule(new URL(req.url, 'http://localhost').pathname === '/play', 'Invalid endpoint');requireRule(originAllowed(req.headers.origin,req.headers.host,allowedOrigins),'Origin not allowed');requireRule(ws.clients.size<maxConnections,'Connection limit reached');ws.handleUpgrade(req, socket, head, client => ws.emit('connection', client,req)); } catch { socket.destroy(); }
  });
  function broadcast(id) { const world = runtime.view(id),receipts=store.load(id).receipts; for (const [client, session] of sockets) if (session.worldId === id && client.readyState === 1 && client.bufferedAmount < 1024 * 1024) client.send(JSON.stringify({ type: 'world', world,acknowledged:Object.keys(receipts).filter(key=>key.startsWith(session.playerId+':')).slice(-128).map(key=>key.slice(session.playerId.length+1)) })); }
  const reqOriginBrowser=client=>!!client.browserOrigin;
  ws.on('connection', (client,request) => {
    client.browserOrigin=request?.headers?.origin;
    client.headerAccessKey=request?.headers?.authorization?.replace(/^Bearer /,'');
    client.alive = true; client.on('pong', () => { client.alive = true; });
    const deadline = setTimeout(() => client.close(1008, 'Authenticate first'), 5000); let authenticated = false, windowAt = Date.now(), messages = 0;
    client.on('message', data => {
      let requestId;try {
        if (Date.now() - windowAt > 1000) { windowAt = Date.now(); messages = 0; } requireRule(++messages <= 30, 'Too many messages');
        const message = JSON.parse(data.toString());
        requestId=message.id;
        if (message.type === 'hello' && !authenticated) {
          requireRule(matchesAccessKey(message.serverAccessKey||client.headerAccessKey,accessKey),'Server access key required');if(definition.clientRuleProtocol&&reqOriginBrowser(client))requireRule(message.clientRuleProtocol===definition.clientRuleProtocol,'Game client was updated. Reload this tab to use the continuous movement controls.');
          const player = runtime.join(message.worldId, '', message.token); const existing = [...sockets].find(([, s]) => s.worldId === message.worldId && s.playerId === player.id); if (existing) existing[0].close(1000, 'Reconnected elsewhere');
          sockets.set(client, { worldId: message.worldId, token: message.token, playerId: player.id });
          if (!runtime.online.has(message.worldId)) runtime.online.set(message.worldId, new Set()); runtime.online.get(message.worldId).add(player.id); authenticated = true; clearTimeout(deadline); broadcast(message.worldId); return;
        }
        requireRule(authenticated, 'Authenticate first'); const session = sockets.get(client);
        if (message.type === 'action') { const result=runtime.act(session.worldId, session.token, message.id, message.action);client.send(JSON.stringify({type:'action-result',id:message.id,accepted:true,revision:result.revision}));if (message.action.kind === 'settings') void jobs.wake(session.worldId); if (['settings', 'travel'].includes(message.action.kind)) jobs.prefetch(session.worldId); }
        else if (message.type === 'generate') jobs.submit(session.worldId, session.token, message.kind, message.target);
        else if (message.type === 'job') jobs.command(session.worldId, session.token, message.action);
        else requireRule(message.type === 'ping', 'Unknown message');
        broadcast(session.worldId);
      } catch (error) { client.send(JSON.stringify({ type: 'error', id:requestId, message: error.message })); }
    });
    client.on('close', () => { clearTimeout(deadline); const session = sockets.get(client); sockets.delete(client); if (session) { if (![...sockets.values()].some(s => s.worldId === session.worldId && s.playerId === session.playerId)) runtime.disconnect(session.worldId,session.playerId); broadcast(session.worldId); } });
  });
  const heartbeat = setInterval(() => { for (const client of ws.clients) { if (!client.alive) { client.terminate(); continue; } client.alive = false; client.ping(); } }, 15000);
  const clocks=new Map(),step=definition.simulationStep||.1;
  const timer=setInterval(()=>{const now=performance.now();for(const [id,players]of runtime.online){if(!players.size){clocks.delete(id);continue;}const previous=clocks.get(id);const elapsed=previous===undefined?step*1000:now-previous;const due=previous===undefined?1:Math.floor((elapsed+1e-6)/(step*1000));const count=Math.min(5,due);if(!count)continue;clocks.set(id,now-Math.max(0,elapsed-due*step*1000));try{for(let n=0;n<count;n++)runtime.tick(id,step);broadcast(id);}catch(error){console.error('Simulation error:',error.message);}}},step*1000);
  let closed=false;
  return { app,runtime, jobs, codeJobs,community,server, async start() { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); }); return server.address(); }, async close() {if(closed)return;closed=true;clearInterval(timer); clearInterval(heartbeat); await jobs.close();await codeJobs.close(); for (const client of ws.clients) client.terminate(); await new Promise(resolve => ws.close(resolve));if(server.listening)await new Promise(resolve => server.close(resolve));community.close(); store.close(); } };
}
