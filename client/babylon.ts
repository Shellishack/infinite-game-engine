// Narrow runtime surface keeps optional Babylon features out of every game's client.
export { Engine } from '@babylonjs/core/Engines/engine';
export { Scene } from '@babylonjs/core/scene';
export { createGameScene } from './babylon-scene';
export { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
export { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
export { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
export { Camera } from '@babylonjs/core/Cameras/camera';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
export { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
export { Texture } from '@babylonjs/core/Materials/Textures/texture';
export { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
export { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
export { TransformNode } from '@babylonjs/core/Meshes/transformNode';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
export { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
export { Quaternion } from '@babylonjs/core/Maths/math.vector';
export { Mesh } from '@babylonjs/core/Meshes/mesh';
export { Vector4 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Culling/ray';
export async function loadGltf() { await import('@babylonjs/loaders/glTF'); }
