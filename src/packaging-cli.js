import {parseArgs} from 'node:util';
import {initializePackaging,checkPackagingEnvironment,buildPackage,exportAndroidSigning,upgradeWindowsInstaller} from './packaging.js';
export async function runPackagingCli(argv) {
  const {values,positionals}=parseArgs({args:argv,allowPositionals:true,options:{project:{type:'string'},target:{type:'string'},profile:{type:'string'},arch:{type:'string'},format:{type:'string'},destination:{type:'string'},'verify-install':{type:'boolean'},'no-install':{type:'boolean'},help:{type:'boolean',short:'h'}}});
  if(values.help||!positionals.length){console.log('Usage: infinite-games package <init|upgrade|doctor|build|signing-export> --target <android|electron> [--project .]\nBuild: --profile release|debug --arch x64|arm64 --format apk|aab --verify-install\nUpgrade: --target electron migrates the default Windows installer to Infinity Atlas.\nSigning backup: signing-export --destination <private-folder-outside-project>\nInit: --no-install writes configuration/templates without installing tools.');return;}
  if(positionals.length!==1)throw Error('Expected one packaging command');
  const options={projectDir:values.project,target:values.target,profile:values.profile,arch:values.arch,format:values.format,verifyInstall:values['verify-install']};
  let result;
  switch(positionals[0]) {
    case 'init':result=await initializePackaging({...options,install:!values['no-install']});break;
    case 'upgrade':if(values.target!=='electron')throw Error('Installer upgrade currently targets Electron');result=await upgradeWindowsInstaller({...options,install:!values['no-install']});break;
    case 'doctor':result=await checkPackagingEnvironment(options);if(!result.passed)process.exitCode=1;break;
    case 'build':result=await buildPackage(options);break;
    case 'signing-export':result=await exportAndroidSigning({...options,destination:values.destination});break;
    default:throw Error('Unknown packaging command');
  }
  console.log(JSON.stringify(result,null,2));return result;
}
