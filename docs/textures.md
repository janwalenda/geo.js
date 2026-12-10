---
title: Textures
group: Guides
---

# Textures (prototype)

A material can map an image onto the faces of a mesh. Texture mapping works in
both Canvas and SVG and produces the same image in both.

```ts
import { BoxGeometry, Material, Mesh } from '@janwalenda/geo';

const crate = new Mesh(
  new BoxGeometry(),
  new Material({ map: 'crate.png' }), // or a Texture, or a data: URL
);
```

{@link MaterialOptions.map} accepts an image URL or a {@link Texture}. A
`Texture` only stores the URL; the renderers load and cache the image
themselves.

## Texture coordinates

Faces are textured through the geometry's {@link Geometry.uvs}: one
{@link Vec2} per face corner, so `uvs[f][k]` belongs to vertex `faces[f][k]`.
Because UVs are stored per corner and not per vertex, a vertex can have
different texture coordinates in different faces, which makes seams possible
(the edges of a box, the wrap-around of a sphere).

Texture space has `(0, 0)` at the **top-left** and `(1, 1)` at the
**bottom-right** corner of the image.

These generators create UVs:

| Geometry                   | Mapping                                       |
| -------------------------- | --------------------------------------------- |
| {@link PlaneGeometry}      | the whole image across the plane              |
| {@link BoxGeometry}        | the whole image on every face                 |
| {@link UVSphereGeometry}   | longitude → u, latitude → v (equirectangular) |
| {@link TorusGeometry}      | around the tube → u, around the ring → v      |
| {@link ParametricGeometry} | `u` and `v` of the surface function           |

Faces of a geometry without UVs fall back to the material's `fill`.

## Lighting

Textured faces are shaded like filled ones: the image is drawn first, then a
black overlay darkens the face according to the flat Lambert lighting. Set
`lit: false` to show the image unchanged.

## Affine distortion and `textureDetail`

Canvas 2D and SVG can only transform images **affinely** (no perspective). Each
textured face is split into triangles, and each triangle gets its own affine
map. Large triangles seen at a steep angle therefore look bent, because true
perspective would shrink their far part more than their near part.

{@link MaterialOptions.textureDetail} hides this by subdividing every
triangle into `n²` smaller ones, each with its own map:

- a number `n` subdivides each triangle edge `n` times (`1` = no subdivision),
- `'auto'` (the default) picks `n` between 1 and 8 from the depth ratio of
  each triangle's corners, so only near, steep triangles get many pieces.

More pieces mean more primitives: keep the default unless a specific face
needs more or less.

## Loading images

- **SVGRenderer** and {@link toSVGString} reference the image URL; the browser
  (or whatever displays the SVG) loads it.
- **CanvasRenderer** loads each image once and skips textured pieces until
  their image has arrived. For an animated scene this is invisible. For a
  single static frame, wait for the images first:

  ```ts
  const list = compile(scene, camera, { width: 640, height: 480 });
  await renderer.loadTextures(list);
  renderer.draw(list);
  ```

  Alternatively set `renderer.onTextureLoad` to a callback that redraws the
  scene whenever an image finishes loading.

`CanvasRenderer` requests images in CORS mode (`crossOrigin = 'anonymous'`),
so textures from the page's own origin, `data:` URLs and images from servers
that send CORS headers (`Access-Control-Allow-Origin`) keep the canvas
exportable (`toDataURL()`, `toBlob()`, `download()`). If a server rejects the
CORS request, the image is loaded again without CORS: it is still drawn, but
it "taints" the canvas and the browser then blocks the export.
