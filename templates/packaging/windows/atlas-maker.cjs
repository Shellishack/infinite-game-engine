const fs=require('node:fs');
const path=require('node:path');
const Maker=require('@electron-forge/maker-base').default;
class AtlasMaker extends Maker{
  name='infinity-atlas';defaultPlatforms=['win32'];
  isSupportedOnCurrentPlatform(){return process.platform==='win32';}
  async make({dir,makeDir,targetArch}){
    const config=JSON.parse(fs.readFileSync(path.join(__dirname,'runtime-config.json'),'utf8'));
    const {buildAtlasInstaller}=require('./windows-builder.cjs');
    const result=await buildAtlasInstaller({appDirectory:dir,outputDirectory:path.join(makeDir,'infinity-atlas',targetArch),config});
    return [result.path];
  }
}
module.exports={AtlasMaker};
