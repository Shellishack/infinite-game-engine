import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {verifyElectronFixture} from '../src/native-electron-verification.js';
const root=resolve(process.argv[2]||'test/fixtures/packaging'),native=join(root,'.infinite-native/electron');
const require=createRequire(join(native,'package.json'));
const report=await verifyElectronFixture({executablePath:require('electron'),args:[native]});
await writeFile(join(native,'native-smoke.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
