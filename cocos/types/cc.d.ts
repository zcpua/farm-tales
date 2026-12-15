/** Minimal Creator 3.8 surface used by GameRoot. Typecheck only; the editor supplies the real module. */

export class Color {
  r: number;
  g: number;
  b: number;
  a: number;
  constructor(r?: number, g?: number, b?: number, a?: number);
  fromHEX(hex: string): Color;
}

export class Vec2 {
  x: number;
  y: number;
}

export class Vec3 {
  x: number;
  y: number;
  z: number;
  constructor(x?: number, y?: number, z?: number);
}

export class Node {
  layer: number;
  active: boolean;
  name: string;
  constructor(name?: string);
  addComponent<T>(type: new () => T): T;
  getComponent<T>(type: new () => T): T | null;
  addChild(node: Node): void;
  setPosition(x: number, y: number, z?: number): void;
}

export class Component {
  node: Node;
  onLoad(): void;
  onDestroy(): void;
  update(dt?: number): void;
  getComponent<T>(type: new () => T): T | null;
}

export class UITransform {
  setContentSize(width: number, height: number): void;
  setAnchorPoint(x: number, y: number): void;
  convertToNodeSpaceAR(point: Vec3): Vec3;
}

export class Graphics {
  fillColor: Color;
  strokeColor: Color;
  lineWidth: number;
  clear(): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  close(): void;
}

/** Not exported at the top level in Creator 3.8: use Label.HorizontalAlign. */
declare enum HorizontalTextAlignment {
  LEFT = 0,
  CENTER = 1,
  RIGHT = 2,
}

export class Label {
  useSystemFont: boolean;
  enableWrapText: boolean;
  fontSize: number;
  lineHeight: number;
  color: Color;
  horizontalAlign: HorizontalTextAlignment;
  string: string;
  static HorizontalAlign: typeof HorizontalTextAlignment;
}

export class ImageAsset {
  readonly width: number;
  readonly height: number;
}

export class Texture2D {
  image: ImageAsset | null;
  setFilters(min: number, mag: number): void;
  static Filter: { NEAREST: number; LINEAR: number };
}

export class SpriteFrame {
  texture: Texture2D;
}

export class Sprite {
  spriteFrame: SpriteFrame | null;
  sizeMode: number;
  static SizeMode: { CUSTOM: number; TRIMMED: number; RAW: number };
}

export const resources: {
  load<T>(path: string, type: new () => T, onComplete: (err: Error | null, asset: T) => void): void;
};

export class EventTouch {
  getUILocation(): Vec2;
}

export class Input {
  static EventType: {
    TOUCH_START: string;
    TOUCH_MOVE: string;
    TOUCH_END: string;
    TOUCH_CANCEL: string;
  };
}

export const input: {
  on(type: string, callback: (event: EventTouch) => void, target?: unknown): void;
  off(type: string, callback: (event: EventTouch) => void, target?: unknown): void;
};

export enum ResolutionPolicy {
  FIXED_WIDTH = 4,
}

export const view: {
  setDesignResolutionSize(width: number, height: number, policy: ResolutionPolicy): void;
};

export const Layers: {
  Enum: { UI_2D: number };
};

export function ccclass(name?: string): ClassDecorator;
export const _decorator: { ccclass: typeof ccclass };
