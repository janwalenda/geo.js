---
title: Render pipeline
group: Guides
---

# Render pipeline

```
scene + camera → compile() → DisplayList → CanvasRenderer | SVGRenderer | toSVGString | your code
```

Geometry never draws itself. {@link compile} is a **pure function**: it turns
a scene and a camera into a {@link DisplayList}, a flat list of 2D primitives
in CSS pixels with all styles already resolved to CSS colors. Renderers only
translate this list into Canvas calls or SVG elements, which is why every
renderer produces the same image. Nothing below the renderers touches the
DOM, so `compile()` also runs in Node.

`renderer.render(scene, camera)` is a shortcut for `compile()` followed by
`renderer.draw(list)`; it returns the list it drew.

## What `compile()` does

For every visible object, in scene-graph order:

1. **Transform.** Matrices are updated, and the vertices are moved into world
   space (for lighting) and into view space (camera at the origin, looking
   down −Z).
2. **Near-plane clipping.** Polygons and lines are clipped against the camera's
   `near` plane (Sutherland–Hodgman), so objects that pass through the camera
   are cut instead of being projected inside out. Faces entirely beyond `far`
   are dropped.
3. **Projection.** The camera's projection matrix maps the clipped points to
   normalized device coordinates and then to CSS pixels (y down). Faces
   outside the viewport are dropped.
4. **Culling.** The sign of the polygon's screen area tells whether its front
   or its back faces the camera; {@link Material.side} decides whether it is
   kept. See [Concepts](./concepts.md#face-culling).
5. **Shading.** The fill color is shaded with flat Lambert lighting from the
   scene's lights (see [Concepts](./concepts.md#materials-and-lighting)).
   Wireframe faces become outlines, textured faces become image pieces.
6. **Sorting.** Canvas and SVG have no depth buffer, so primitives are drawn
   back to front (painter's algorithm). Sorting by distance alone fails for
   faces of very different size (a large floor tile can have its center
   nearer to the camera than an object standing on it). Wherever two faces
   overlap on screen, their planes therefore decide which one is in front
   (as in Newell's algorithm), and the order is a topological sort of these
   constraints. Intersecting faces and cycles fall back to the distance
   order. Pass `sort: false` to keep the scene order instead.

## The display list

```ts
interface DisplayList {
  width: number; // CSS pixels
  height: number;
  background: string | null; // CSS color
  primitives: Primitive[]; // in drawing order
}
```

A {@link Primitive} is one of

| `type`       | Interface                 | Meaning                                                  |
| ------------ | ------------------------- | -------------------------------------------------------- |
| `'polygon'`  | {@link PolygonPrimitive}  | closed, filled polygon (a face or a closed 2D shape)     |
| `'polyline'` | {@link PolylinePrimitive} | open or closed line strip (3D lines, wireframes, graphs) |
| `'circle'`   | {@link CirclePrimitive}   | circle (points of a point cloud, 2D circles)             |
| `'image'`    | {@link ImagePrimitive}    | a piece of a texture, clipped to a triangle              |

All coordinates are flat arrays `[x0, y0, x1, y1, …]` in CSS pixels. Every
primitive except `image` carries a {@link PrimitiveStyle}: `fill` and `stroke`
(CSS colors or `null`), `lineWidth` and `opacity`. Narrow by `type` before
reading them.

## Server-side rendering

Because `compile()` and {@link toSVGString} need no DOM, a scene can be
rendered to an SVG document in Node, e.g. for static images or tests:

```ts
import {
  BoxGeometry,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vec3,
  compile,
  toSVGString,
} from '@janwalenda/geo';

const scene = new Scene().add(new Mesh(new BoxGeometry()));
const camera = new PerspectiveCamera();
camera.position.set(2, 2, 3);
camera.lookAt(new Vec3());

const svg = toSVGString(compile(scene, camera, { width: 400, height: 300 }));
```

## Writing your own output

A new output format only has to walk the display list. This function draws a
list into any Canvas 2D context you manage yourself (textures left out):

```ts
import type { DisplayList } from '@janwalenda/geo';

function drawList(ctx: CanvasRenderingContext2D, list: DisplayList): void {
  ctx.clearRect(0, 0, list.width, list.height);
  for (const p of list.primitives) {
    if (p.type === 'image') continue; // textures: see CanvasRenderer
    ctx.globalAlpha = p.opacity;
    ctx.beginPath();
    if (p.type === 'circle') {
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    } else {
      for (let i = 0; i < p.points.length; i += 2) {
        ctx.lineTo(p.points[i], p.points[i + 1]);
      }
      if (p.type === 'polygon' || p.closed) ctx.closePath();
    }
    if (p.fill) {
      ctx.fillStyle = p.fill;
      ctx.fill();
    }
    if (p.stroke) {
      ctx.strokeStyle = p.stroke;
      ctx.lineWidth = p.lineWidth;
      ctx.stroke();
    }
  }
}
```

To plug a format into the renderer API (`render()`, `render2D()`, downloads),
extend {@link Renderer} and implement `domElement`, `mimeType`,
`fileExtension`, `setSize()`, `draw()`, `toDataURL()` and `toBlob()`.

## Projecting single points

{@link projectPoint} maps one world-space point to CSS pixels with the same
camera math, e.g. to position an HTML label or a 2D shape over a 3D object.
It returns `null` for points behind the camera.
