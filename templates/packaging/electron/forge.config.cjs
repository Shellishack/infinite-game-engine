const fs=require('node:fs');
const path=require('node:path');
const {AtlasMaker}=require('./atlas-maker.cjs');
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'runtime-config.json'),'utf8'));
module.exports={
  packagerConfig:{asar:true,appBundleId:config.appId,name:config.name,
    ...(process.env.INFINITE_WINDOWS_CERTIFICATE?{windowsSign:{certificateFile:process.env.INFINITE_WINDOWS_CERTIFICATE,certificatePassword:process.env.INFINITE_WINDOWS_CERTIFICATE_PASSWORD}}:{}),
    ignore:[/^\/out(?:\/|$)/,/^\/\.build-lock/,/^\/template\.json$/,/^\/server\.mjs$/,/^\/package-lock\.json$/,/^\/windows-builder\.cjs$/,/^\/atlas-maker\.cjs$/,/^\/atlas-installer\.nsi$/],
    ...(process.env.INFINITE_APPLE_SIGN_IDENTITY?{osxSign:{identity:process.env.INFINITE_APPLE_SIGN_IDENTITY}}:{}),
    ...(process.env.INFINITE_APPLE_ID&&process.env.INFINITE_APPLE_PASSWORD&&process.env.INFINITE_APPLE_TEAM?{osxNotarize:{appleId:process.env.INFINITE_APPLE_ID,appleIdPassword:process.env.INFINITE_APPLE_PASSWORD,teamId:process.env.INFINITE_APPLE_TEAM}}:{}),
    ...(config.icons.desktop?{icon:path.join(__dirname,'payload',config.icons.desktop)}:{}),
    ...(!config.icons.desktop&&process.platform==='win32'?{icon:path.join(__dirname,'windows-ui/assets/atlas.ico')}:{}),
  },
  makers:[
    new AtlasMaker({},['win32']),
    {name:'@electron-forge/maker-dmg',platforms:['darwin'],config:{}},
    {name:'@electron-forge/maker-deb',platforms:['linux'],config:{}},
    {name:'@electron-forge/maker-rpm',platforms:['linux'],config:{}},
  ],
};
