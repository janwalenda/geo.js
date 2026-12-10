import { Color } from './Color';
import { Object3D } from './Object3D';
import type { ColorLike } from './types';

/** Base class of all lights. */
export abstract class Light extends Object3D {
  /** Light color; multiplied with {@link Light.intensity}. */
  color: Color;

  constructor(
    color: ColorLike = '#ffffff',
    /** Brightness factor applied to {@link Light.color}. */
    public intensity = 1,
  ) {
    super();
    this.color = Color.from(color);
  }
}
