import {contextBridge,ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('atlasSetup',{
  inspect:()=>ipcRenderer.invoke('atlas:inspect'),browse:()=>ipcRenderer.invoke('atlas:browse'),
  operate:(input:{operation:'install'|'repair'|'uninstall';location?:string;startMenu?:boolean;desktop?:boolean})=>ipcRenderer.invoke('atlas:operate',input),
  launch:()=>ipcRenderer.invoke('atlas:launch'),close:()=>ipcRenderer.invoke('atlas:close'),minimize:()=>ipcRenderer.invoke('atlas:minimize'),
  onProgress:(callback:(message:{operation:string;stage:string;phase:string;completed:number;total:number;file?:string})=>void)=>{const listener=(_event:unknown,message:any)=>callback(message);ipcRenderer.on('atlas:progress',listener);return()=>{ipcRenderer.removeListener('atlas:progress',listener);};},
});
