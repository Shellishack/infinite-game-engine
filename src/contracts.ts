export interface RenderingProfile {version:1;backend:'babylonjs';views:ViewMode[];entrypoint:string}
export type ViewMode = '2d' | '2.5d' | '3d';
export type MediaRole = 'content' | 'image' | 'sprite' | 'model' | 'animation' | 'music' | 'sound';
export interface Position { x: number; y: number; z: number }
export interface Resource { id: string; role: MediaRole; url: string; hash: string; bytes: number; format: string; views: ViewMode[]; slot?:string;layout?:{columns:number;rows:number};frames?:number|{id:number;x:number;y:number;width:number;height:number}[] }
export interface AssetPack { version: 1; id: string; revision: number; style: string; resources: Resource[]; provenance: { source: string; license: string }; palette: string[] }
export interface AssetChunk { id: string; packId: string; history: string[]; preview?: AssetPack }
export type HarnessCapability = MediaRole | 'logic' | 'behavior';
export interface CodeArtifact {format:'infinite-games-code';version:1;apiVersion:1;kind:'behavior'|'rules';source:string;hash:string}
export interface RuleModule {id:string;actions:string[];policy:{energy?:boolean;items?:string[];maxGrant?:number};code:CodeArtifact}
export interface GenerationJob { id: string; kind: 'content' | 'assets' | 'behavior' | 'rules'; target: string; status: 'queued' | 'running' | 'preview' | 'complete' | 'failed' | 'cancelled' | 'interrupted'; snapshot?: string; dependencies?: Record<string, string|number>; baseVersion?:number; output?: unknown; error?: string }
export interface Harness { capabilities: HarnessCapability[]; generate(input: { skill: string; context: unknown; signal?: AbortSignal }): Promise<unknown> }
export interface GameplayModule { id: string; initial(seed: string): unknown; act(world: any, player: any, action: any): void; tick?(world: any, seconds: number): void; generationContext(world: any, target: string): unknown; validate(candidate: unknown, world: any): void; publish(world: any, candidate: any): void }
export interface CompositionRef { id: string; version: string }
export interface GameComposition { id: string; version: string; gameplay: (CompositionRef & { role: 'primary' | 'supporting' })[]; style: CompositionRef; integrations: CompositionRef[] }
export interface GameDefinition { rendering?:RenderingProfile; version: 1; id: string; name: string; defaultView: ViewMode; supportedViews: ViewMode[]; rulesVersion: number; modules: string[]; adapter: GameplayModule; skill: string; composition?:GameComposition; gameplay?:{text:string;hash:string};contentContract?:string;bootstrap?:BootstrapPackage;assets?:{id:string;resources:Resource[];provenance:unknown} }
export interface BootstrapPackage {rendering?:RenderingProfile;format:'infinite-games-bootstrap';version:1;gameId:string;gameplayHash:string;rulesVersion:number;contentContract:string;entrypoints:{client:string;rules:string;server:string};sourceHashes:Record<string,string>;bootstrapChunks:{target:string;file:string}[]}
export interface CommunityChunkPackage {format:'infinite-games-chunk';version:1;id:string;payload:{metadata:{title:string;description:string;author:string;license:string;tags:string[]};compatibility:{gameId:string;rulesVersion:number;contentContract:string;gameplayHash:string};content?:unknown;assets?:unknown;story?:{summary:string;notes:string[]}}}
export interface WorldStore { load(id: string): any; save(world: any): void; transaction<T>(work: () => T): T; list(): any[]; close(): void }
