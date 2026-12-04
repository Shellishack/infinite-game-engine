import React,{useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {GameStart} from '@infinite-games/engine/client/ui';
import {useGameSession} from '@infinite-games/engine/client/session';
import {Engine,Scene,FreeCamera,Vector3,MeshBuilder,HemisphericLight} from '@babylonjs/core';
import {definition} from '../game/definition.js';
function Fixture(){const session=useGameSession('packaging-fixture',{definition});
  useEffect(()=>{(window as any).fixture=session;},[session]);
  useEffect(()=>{const canvas=document.querySelector('canvas')!;const engine=new Engine(canvas,true);const scene=new Scene(engine);new FreeCamera('camera',new Vector3(0,2,-5),scene).setTarget(Vector3.Zero());new HemisphericLight('light',new Vector3(0,1,0),scene);MeshBuilder.CreateBox('box',{},scene);engine.runRenderLoop(()=>{scene.render();canvas.dataset.rendered='true';});return()=>{engine.dispose();};},[]);
  return <canvas width="640" height="480"/>;
}
function App(){
  const showHome=!new URLSearchParams(location.search).has('skip-home');
  return <GameStart home={showHome?{title:'Packaging fixture'}:undefined}><Fixture/></GameStart>;
}
createRoot(document.getElementById('root')!).render(<App/>);
