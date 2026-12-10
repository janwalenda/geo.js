// Keeps the examples and claims in docs/*.md honest: they must hold for the
// real API. Update this file together with the guides.
import { describe, expect, it } from 'vitest';

import {
  BoxGeometry,
  compile,
  type DisplayList,
  Material,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  Vec3,
} from '../src';

function camera(): PerspectiveCamera {
  const cam = new PerspectiveCamera();
  cam.position.set(2, 2, 3);
  cam.lookAt(new Vec3());
  return cam;
}

/** The `drawList` example of docs/pipeline.md. */
function drawList(ctx: CanvasRenderingContext2D, list: DisplayList): void {
  ctx.clearRect(0, 0, list.width, list.height);
  for (const p of list.primitives) {
    if (p.type === 'image') {
      continue;
    }
    ctx.globalAlpha = p.opacity;
    ctx.beginPath();
    if (p.type === 'circle') {
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    } else {
      for (let i = 0; i < p.points.length; i += 2) {
        ctx.lineTo(p.points[i], p.points[i + 1]);
      }
      if (p.type === 'polygon' || p.closed) {
        ctx.closePath();
      }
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

/** A context that only counts the calls `drawList` makes. */
function countingContext(): {
  ctx: CanvasRenderingContext2D;
  calls: Record<string, number>;
} {
  const calls: Record<string, number> = {};
  const ctx = new Proxy(
    {},
    {
      get: (_, name: string) => () => {
        calls[name] = (calls[name] ?? 0) + 1;
      },
      set: () => true,
    },
  ) as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe('docs/concepts.md', () => {
  it('vector methods mutate and chain', () => {
    const v = new Vec3(1, 2, 3);
    v.add(new Vec3(1, 0, 0)).scale(2);
    expect(v.toArray()).toEqual([4, 4, 6]);
  });

  it("side 'auto' culls filled faces but keeps wireframe back faces", () => {
    const mesh = new Mesh(new BoxGeometry());
    const scene = new Scene().add(mesh);
    const count = (): number =>
      compile(scene, camera(), { width: 400, height: 300 }).primitives.length;
    const filled = count();
    mesh.material.wireframe = true;
    expect(count()).toBe(6);
    expect(filled).toBe(3);
  });
});

describe('docs/pipeline.md', () => {
  it('drawList draws every primitive of a compiled scene', () => {
    const scene = new Scene().add(new Mesh(new BoxGeometry()));
    const list = compile(scene, camera(), { width: 400, height: 300 });
    const { ctx, calls } = countingContext();
    drawList(ctx, list);
    expect(calls.beginPath).toBe(list.primitives.length);
    expect(calls.fill).toBe(3);
  });
});

describe('docs/textures.md', () => {
  it('a textured box yields image pieces plus a lighting overlay', () => {
    const crate = new Mesh(
      new BoxGeometry(),
      new Material({ map: 'crate.png' }),
    );
    expect(crate.material.map).toBeInstanceOf(Texture);
    const list = compile(new Scene().add(crate), camera(), {
      width: 400,
      height: 300,
    });
    const images = list.primitives.filter((p) => p.type === 'image');
    expect(images.length).toBeGreaterThanOrEqual(6); // ≥ 2 triangles × 3 faces
    expect(images.every((p) => p.src === 'crate.png')).toBe(true);
  });

  it('geometries without UVs fall back to the fill color', () => {
    const plain = new BoxGeometry();
    plain.uvs = null;
    const mesh = new Mesh(
      plain,
      new Material({ map: 'crate.png', fill: '#ff0000', lit: false }),
    );
    const list = compile(new Scene().add(mesh), camera(), {
      width: 400,
      height: 300,
    });
    expect(list.primitives.some((p) => p.type === 'image')).toBe(false);
    expect(list.primitives.map((p) => p.type === 'polygon' && p.fill)).toEqual([
      '#ff0000',
      '#ff0000',
      '#ff0000',
    ]);
  });
});
