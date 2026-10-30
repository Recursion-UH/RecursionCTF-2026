// Generated from docs/packet.md by src/tools/gen-protocol.ts. Do not edit.

export const NET_CHANNEL_RELIABLE = 0
export const NET_CHANNEL_SNAPSHOT = 1
export const FRAME_PROTOCOL_VERSION = 2
export const MSG_HELLO = 1
export const MSG_SESSION = 2
export const MSG_SPAWN = 3
export const MSG_UNSPAWN = 4
export const MSG_WORLD = 5
export const MSG_INPUT = 6
export const MSG_TEXT = 7
export const MSG_SNAPSHOT = 8
export const MSG_WANT = 9
export const MSG_REGION = 10
export const MSG_PROG = 11
export const MSG_BROWSER = 12
export const MSG_WORLD_META = 13
export const MSG_DIALOG = 15
export const MSG_EDIT = 16
export const MSG_CELL_UPDATE = 17
export const MSG_FAIL = 255
export const DOOR_KIND_NORMAL = 0
export const DOOR_KIND_PASSWORD = 1

export const RegionId = {
  ISLAND: 0,
  CONCORDANCE: 1,
} as const

export type RegionId = 0 | 1

export const MaterialId = {
  AIR: 0,
  GRASS: 1,
  WATER: 2,
  STONE: 3,
  DIRT: 4,
  DOOR: 5,
  RESERVED_6: 6,
  CARPET: 7,
  MONUMENT: 8,
  INLAY: 9,
  GALLERY: 10,
} as const

export type MaterialId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export const CellType = {
  U8: 1,
  U16: 2,
  U32: 3,
  U64: 4,
} as const

export type CellType = 1 | 2 | 3 | 4

export const TextKind = {
  WORLD: 0,
  FLAG: 1,
  NOTICE: 2,
  ANNOUNCE: 4,
} as const

export type TextKind = 0 | 1 | 2 | 4

export const DialogId = {
  PASSWORD: 1,
  CHAT: 2,
  FLAG: 3,
} as const

export type DialogId = 1 | 2 | 3

export const DialogResult = {
  FIRST: 0,
  SECOND: 1,
  CANCEL: 2,
} as const

export type DialogResult = 0 | 1 | 2

export const EditAction = {
  PLACE: 0,
  BREAK: 1,
} as const

export type EditAction = 0 | 1

export const PlayerFacing = {
  UP: 0,
  RIGHT: 1,
  DOWN: 2,
  LEFT: 3,
  UP_LEFT: 4,
  UP_RIGHT: 5,
  DOWN_RIGHT: 6,
  DOWN_LEFT: 7,
  COUNT: 8,
} as const

export type PlayerFacing = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

export const CellFlags = {
  NONE: 0,
  SOLID: 1,
  BREAKABLE: 2,
} as const

export type CellFlags = number

export const PlayerFlags = {
  ALIVE: 1,
} as const

export type PlayerFlags = number

export const Reason = {
  SLOT_TAKEN: 3,
  WORLD_MISSING: 4,
} as const

export type Reason = 3 | 4

export interface Text {
  readonly length: number
  readonly value: Uint8Array
}

export interface SnapshotRecord {
  readonly x: number
  readonly y: number
  readonly facing: PlayerFacing
  readonly flags: PlayerFlags
  readonly name: Text
}

export interface RegionMeta {
  readonly regionId: RegionId
  readonly name: Text
  readonly width: number
  readonly height: number
  readonly baseX: number
  readonly baseY: number
}

export interface Run {
  readonly repeat: number
  readonly cell: Cell
}

export interface Cell {
  readonly id: MaterialId
  readonly flags: CellFlags
  readonly extraCount: number
  readonly vars: readonly Var[]
}

export interface Var {
  readonly type: CellType
  readonly value: Uint8Array
}

export interface HelloMessage {
  readonly version: number
  readonly publicKey: Uint8Array
}

export interface SessionMessage {
  readonly serverKey: Uint8Array
}

export interface SpawnMessage {
  readonly world: number
  readonly name: Text
}

export interface UnspawnMessage {
}

export interface WorldMetaMessage {
  readonly chunkSide: number
  readonly regionCount: number
  readonly spawnX: number
  readonly spawnY: number
  readonly regions: readonly RegionMeta[]
}

export interface WorldMessage {
  readonly index: number
  readonly runs: readonly Run[]
}

export interface InputMessage {
  readonly x: number
  readonly y: number
  readonly facing: PlayerFacing
}

export interface TextMessage {
  readonly kind: TextKind
  readonly length: number
  readonly text: Text
}

export interface SnapshotMessage {
  readonly self: number
  readonly occupied: number
  readonly records: readonly SnapshotRecord[]
}

export interface WantMessage {
  readonly region: number
}

export interface RegionMessage {
  readonly region: number
  readonly code: Uint8Array
}

export interface ProgMessage {
  readonly instructions: number
  readonly entry: number
  readonly dataSize: number
  readonly chunkLength: number
  readonly chunk: Uint8Array
}

export interface DialogMessage {
  readonly id: DialogId
  readonly result: DialogResult
  readonly body: Text
}

export interface EditMessage {
  readonly action: EditAction
}

export interface CellUpdateMessage {
  readonly x: number
  readonly y: number
  readonly cell: Cell
}

export interface BrowserRequestMessage {
  readonly world: number
}

export interface BrowserReplyMessage {
  readonly worldCount: number
  readonly counts: readonly number[]
  readonly maxRoster: number
  readonly rosterCount: number
  readonly roster: readonly Text[]
}

export interface FailMessage {
  readonly reason: Reason
}
