export interface Session { worldId: string; playerId: string; token: string }
export interface Control { label: string; action: Record<string, unknown>; disabled?: boolean }
export interface ClientOptions { name: string; description: string; theme: string; defaultSeed: string; defaultView: string; guide: string[]; controls: (world: any, player: any, selected: any, cell: {x: number; z: number}, catalog: any) => Control[]; summary: (world: any) => string }
export interface SceneProps { world: any; player: any; view: string; selected?: string; cell?: {x: number; z: number}; onSelect: (id: string) => void; onCell: (cell: {x: number; z: number}) => void; move: (dx: number, dz: number) => void; preview?: any }
