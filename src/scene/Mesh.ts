import type { Geometry } from '../geometry/Geometry';
import { Material } from './Material';
import { Object3D } from './Object3D';

/**
 * Polygon mesh placed in the scene. Geometry and material may be shared between
 * meshes.
 */
export class Mesh extends Object3D {
  constructor(
    /** Shape in local space. */
    public geometry: Geometry,
    /** Surface appearance of all faces. */
    public material: Material = new Material(),
  ) {
    super();
  }
}
