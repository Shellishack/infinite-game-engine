import {createCommunityServer} from '../src/community-server.js';
const server=createCommunityServer({root:process.env.INFINITE_COMMUNITY_DIRECTORY,port:Number(process.env.PORT||8797),host:process.env.HOST||'127.0.0.1',publishToken:process.env.INFINITE_COMMUNITY_PUBLISH_TOKEN});
await server.start();console.log('Community library at http://127.0.0.1:'+(process.env.PORT||8797));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void server.close().then(()=>process.exit(0)));
