---
title: Concepts
group: Guides
---

# Concepts

This page explains the conventions geo.js is built on. The API reference
documents every class and function; this page explains how they fit together.

## Coordinates and units

- **3D world space is right-handed:** +X points right, +Y up and +Z towards
  the viewer. Cameras look down their local −Z axis.
- **Screen space** (2D shapes, display lists) is in CSS pixels with the origin
  at the top-left corner and +Y pointing **down**. Positive 2D rotations are
  therefore clockwise on screen.
- **Angles** are in radians everywhere, except
  {@link PerspectiveCameraOptions.fov}, which is in degrees.
- **Colors** are {@link Color} objects with channels in [0, 1]. Wherever a
  color is accepted, a {@link ColorLike} also works: a CSS string (`#rgb`,
  `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `transparent` or a basic color
  name), a hex number such as `0x4f7cff`, or a `Color`.

## Vectors and matrices mutate

Methods of {@link Vec2}, {@link Vec3}, {@link Vec4}, {@link Quat},
{@link Mat3}, {@link Mat4} and {@link Color} change `this` and return it, so
calls can be chained without allocating:

```ts
const v = new Vec3(1, 2, 3);
v.add(new Vec3(1, 0, 0)).scale(2); // v is now (4, 4, 6)
```

Call `.clone()` first when the original has to be kept. Static helpers such as
`Vec3.cross(a, b)` always return a new object.

Matrices are stored **column-major** in `elements` (`elements[col * 4 + row]`
for {@link Mat4}) and act on column vectors (`v' = M · v`). `Mat4.set()` and
`Mat3.set()` take their arguments in row-major order for readability.

## The scene graph

A scene is a tree of {@link Object3D} nodes; {@link Scene} is the usual root
and adds a background color. Every node has a local transform:

- `position` – a {@link Vec3} relative to the parent,
- `rotation` – a {@link Quat} (set it with `setRotationFromEuler()`,
  `rotateX/Y/Z()`, `rotateOnAxis()` or `lookAt()`),
- `scale` – a {@link Vec3}.

The local matrix is `T · R · S`; the world matrix is `parent.world · local`.
`compile()` updates all matrices before drawing, so you never have to call
`updateMatrix()` yourself unless you read `worldMatrix` in your own code.

Drawable nodes are {@link Mesh} (a {@link Geometry} plus a {@link Material}),
{@link Polyline} (a 3D line) and {@link Points} (a point cloud). Lights and
cameras are nodes too, so they can be attached to other objects.

## Geometry and faces

A {@link Geometry} stores shared `vertices` and `faces` as lists of vertex
indices. Faces may have three or more corners; quads stay quads, which gives
cleaner Canvas and SVG output than triangles. Faces must be planar and convex.

The **front** of a face is the side from which its corners appear
counter-clockwise. Generated geometries (box, sphere, torus, …) have their
fronts on the outside. For {@link ParametricGeometry} the front is the side
that `∂f/∂u × ∂f/∂v` points to.

## Face culling

{@link Material.side} decides which faces are drawn:

| `side`     | Drawn faces                                                         |
| ---------- | ------------------------------------------------------------------- |
| `'front'`  | faces whose front points at the camera (back-face culling)          |
| `'back'`   | only faces seen from behind                                         |
| `'double'` | both; the back side is lit as if its normal pointed at you          |
| `'auto'`   | `'front'` for filled materials, `'double'` for wireframes (default) |

Closed meshes only need their front faces, because the back faces are hidden
anyway. Open surfaces (a plane, a parametric surface) usually want
`'double'`. Wireframes draw both sides by default so the far edges of a
closed mesh stay visible; set `side: 'front'` for a wireframe with hidden
back edges.

## Materials and lighting

A {@link Material} describes how faces, lines and points look: `fill`,
`stroke`, `lineWidth`, `opacity`, `wireframe`, `pointSize` and an optional
texture `map`. The same material can be shared by many meshes.

Lighting is **flat** (one color per face) and follows Lambert's law. For a face
with unit normal `n`, the fill color is multiplied by

```
ambient + Σ directional · max(0, n · toLight) + Σ point · max(0, n · toLight)
```

and clamped to [0, 1]. {@link AmbientLight} lights every face evenly,
{@link DirectionalLight} shines from its position towards its `target`, and
{@link PointLight} shines from its position in all directions (without
distance falloff). A scene **without any light** shows the fill colors
unchanged, and `lit: false` turns shading off for a single material.

### Seams

Neighbouring filled polygons show thin anti-aliasing gaps in both Canvas and
SVG. To hide them, opaque faces without a stroke get a hairline outline in
their own fill color. {@link RendererOptions.seams} sets its width
(default `0.5` px); `0` turns it off.

## 2D shapes

{@link Shape2D} subclasses ({@link Circle}, {@link Rect}, {@link Polygon},
{@link FunctionGraph}, …) are outlines in local coordinates plus a transform
(`position`, `rotation`, `scale`) in screen pixels. They turn into the same
display-list primitives as 3D faces, so they look identical in every
renderer. Draw them alone with `renderer.render2D(shapes)` or on top of a 3D
scene with `renderer.render(scene, camera, shapes)`.

Closed shapes (polygons, full circles, ellipses) are filled with `fill`; open
shapes (lines, graphs, arcs without `closeArc`) only use `stroke`.

To place a 2D label at a 3D point, project the point with
{@link projectPoint}.

## Next

- [Render pipeline](./pipeline.md) – what `compile()` does and how to write
  your own output format.
- [Textures](./textures.md) – images on faces.
