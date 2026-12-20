import {parseArgs} from 'node:util';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {engineAttribution} from './engine-attribution.js';

export async function runCli(argv=process.argv.slice(2)){
 if(argv[0]==='package')return (await import('./packaging-cli.js')).runPackagingCli(argv.slice(1));
 if(argv[0]==='publish'){
   const {runPlayPublishingCli}=await import('./play-publishing.js');
   if(argv.length===1||argv[1]==='--help'||argv[1]==='-h')return runPlayPublishingCli(['--help']);
   if(argv[1]==='play')return runPlayPublishingCli(argv.slice(2));
   if(argv[1]==='apple')return (await import('./apple-publishing.js')).runApplePublishingCli(argv.slice(2));
   throw Error('Expected publish play or publish apple');
 }
 const {values,positionals}=parseArgs({args:argv,allowPositionals:true,options:{project:{type:'string'},host:{type:'string'},port:{type:'string'},data:{type:'string'},public:{type:'string'},library:{type:'string'},'allow-origin':{type:'string',multiple:true},'token-file':{type:'string'},'trust-proxy':{type:'string'},help:{type:'boolean',short:'h'},version:{type:'boolean'}}});
 if(values.version){console.log(`${engineAttribution.name} ${engineAttribution.version}`);return;}
 if(values.help||!positionals.length){console.log('Usage: infinite-games serve --project <game-folder> [--port 8793] [--host 127.0.0.1]\n\nOptions: --data <folder> --public <client-build> --library <folder>\n         --allow-origin <exact-client-origin> (repeatable)\n         --token-file <access-key-file> --trust-proxy <trusted-IP-or-subnet>\n\nGame logic, saves and generation run on this server. Browser clients may be hosted separately.\nRemote binding requires INFINITE_SERVER_TOKEN or --token-file (24+ characters).');return;}
 if(positionals[0]!=='serve'||positionals.length!==1)throw Error('Expected the serve command');
 const host=values.host||process.env.HOST||'127.0.0.1',accessKey=values['token-file']?readFileSync(resolve(values['token-file']),'utf8').trim():process.env.INFINITE_SERVER_TOKEN||'';
 if(!['127.0.0.1','localhost','::1'].includes(host)&&accessKey.length<24)throw Error('Network hosting requires a server access key (24+ characters)');
 const port=values.port!==undefined?Number(values.port):process.env.PORT?Number(process.env.PORT):undefined;if(port!==undefined&&(!Number.isInteger(port)||port<0||port>65535))throw Error('Port must be an integer from 0 to 65535');
 const {startEngineServer}=await import('./server-runtime.js');
 const result=await startEngineServer({projectDir:values.project||process.cwd(),host,port,dataDir:values.data,publicDir:values.public,libraryRoot:values.library,accessKey,allowedOrigins:values['allow-origin']||process.env.INFINITE_CLIENT_ORIGINS?.split(',').filter(Boolean)||[],trustProxy:values['trust-proxy']||false});
 console.log(`${result.definition.name}: http://${host.includes(':')?'['+host+']':host}:${result.address.port}`);
 let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;await result.service.close();process.exit(0);};process.once('SIGINT',stop);process.once('SIGTERM',stop);return result;
}
