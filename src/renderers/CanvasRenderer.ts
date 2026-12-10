import type { DisplayList, ImagePrimitive, Primitive } from '../render/types';
import { devicePixelRatioOr, noop } from './helpers';
import { Renderer } from './Renderer';
import type { CanvasImageType, CanvasRendererOptions } from './types';

const EXTENSIONS: Readonly<Record<CanvasImageType, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

/** Renders into a `<canvas>` with the 2D context, sharp on high-DPI screens. */
export class CanvasRenderer extends Renderer {
  override readonly domElement: HTMLCanvasElement;
  /** The canvas' 2D context. */
  readonly context: CanvasRenderingContext2D;
  /**
   * Device pixels per CSS pixel. Takes effect on the next
   * {@link CanvasRenderer.setSize}.
   */
  pixelRatio: number;
  /** Image format of exports (`toDataURL`, `toBlob`, downloads). */
  imageType: CanvasImageType;
  /**
   * Quality `0…1` for lossy export formats; `undefined` for the browser
   * default.
   */
  imageQuality: number | undefined;
  /**
   * Called once a texture image has finished loading (e.g. to redraw a static
   * scene). Textured pieces whose image is not loaded yet are skipped when
   * drawing.
   */
  onTextureLoad: ((src: string) => void) | null = null;
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly pending = new Map<string, Promise<void>>();

  constructor(options: CanvasRendererOptions = {}) {
    super(options);
    this.domElement = options.canvas ?? document.createElement('canvas');
    const context = this.domElement.getContext('2d');
    if (!context) {
      throw new Error('geo: canvas 2D context is not available');
    }
    this.context = context;
    this.pixelRatio = options.pixelRatio ?? devicePixelRatioOr(1);
    this.imageType = options.imageType ?? 'image/png';
    this.imageQuality = options.imageQuality;
    this.setSize(this.width, this.height);
  }

  override get mimeType(): string {
    return this.imageType;
  }

  override get fileExtension(): string {
    return EXTENSIONS[this.imageType];
  }

  /**
   * The current frame at full backing-store resolution (CSS size ×
   * `pixelRatio`).
   */
  override toDataURL(): string {
    return this.domElement.toDataURL(this.imageType, this.imageQuality);
  }

  /**
   * The current frame at full backing-store resolution (CSS size ×
   * `pixelRatio`).
   */
  override toBlob(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      this.domElement.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('geo: canvas could not be encoded as an image'));
          }
        },
        this.imageType,
        this.imageQuality,
      );
    });
  }

  override setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const canvas = this.domElement;
    canvas.width = Math.round(width * this.pixelRatio);
    canvas.height = Math.round(height * this.pixelRatio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  override draw(list: DisplayList): void {
    const ctx = this.context;
    const ratio = this.pixelRatio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.domElement.width, this.domElement.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (list.background) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = list.background;
      ctx.fillRect(0, 0, list.width, list.height);
    }
    for (const p of list.primitives) {
      this.drawPrimitive(p);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Start loading every texture used by `list` and resolve once all are loaded
   * (failed images resolve too and stay invisible). Useful before a single
   * static draw.
   */
  loadTextures(list: DisplayList): Promise<void> {
    const waits: Promise<void>[] = [];
    for (const p of list.primitives) {
      if (p.type !== 'image') {
        continue;
      }
      this.image(p.src);
      const wait = this.pending.get(p.src);
      if (wait) {
        waits.push(wait);
      }
    }
    return Promise.all(waits).then(() => undefined);
  }

  /** Cached image for `src`, created (and loading) on first use. */
  private image(src: string): HTMLImageElement {
    const cached = this.images.get(src);
    if (cached) {
      return cached;
    }
    // The executor runs synchronously, so `resolve` is set before it is used.
    let resolve: () => void = noop;
    this.pending.set(
      src,
      new Promise<void>((r) => {
        resolve = r;
      }),
    );
    return this.loadImage(src, true, resolve);
  }

  /**
   * Load `src` and cache the image. With `cors`, the image is requested in CORS
   * mode: it then does not taint the canvas, so exports keep working, if the
   * server allows it. Servers without CORS headers reject such a request, so
   * on error the image is requested once more without CORS – it is drawn
   * then, but exporting the canvas fails (the browser's security rule).
   */
  private loadImage(
    src: string,
    cors: boolean,
    resolve: () => void,
  ): HTMLImageElement {
    const img = new Image();
    if (cors) {
      img.crossOrigin = 'anonymous';
    }
    this.images.set(src, img);
    const done = (): void => {
      this.pending.delete(src);
      resolve();
    };
    img.onload = () => {
      done();
      this.onTextureLoad?.(src);
    };
    img.onerror = () => {
      if (cors) {
        this.loadImage(src, false, resolve);
      } else {
        done();
      }
    };
    img.src = src;
    return img;
  }

  /**
   * Clip to the piece's polygon, then draw the image as the unit square under
   * its affine map.
   */
  private drawImagePiece(p: ImagePrimitive): void {
    const img = this.image(p.src);
    if (!img.complete || img.naturalWidth === 0) {
      return;
    }
    const ctx = this.context;
    const r = this.pixelRatio;
    const [a, b, c, d, e, f] = p.transform;
    ctx.save();
    ctx.globalAlpha = p.opacity;
    ctx.beginPath();
    ctx.moveTo(p.points[0], p.points[1]);
    for (let i = 2; i < p.points.length; i += 2) {
      ctx.lineTo(p.points[i], p.points[i + 1]);
    }
    ctx.closePath();
    ctx.clip();
    ctx.setTransform(a * r, b * r, c * r, d * r, e * r, f * r);
    ctx.drawImage(img, 0, 0, 1, 1);
    ctx.restore();
  }

  private drawPrimitive(p: Primitive): void {
    if (p.type === 'image') {
      this.drawImagePiece(p);
      return;
    }
    const ctx = this.context;
    ctx.globalAlpha = p.opacity;
    ctx.beginPath();
    if (p.type === 'circle') {
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    } else {
      ctx.moveTo(p.points[0], p.points[1]);
      for (let i = 2; i < p.points.length; i += 2) {
        ctx.lineTo(p.points[i], p.points[i + 1]);
      }
      if (p.type === 'polygon' || p.closed) {
        ctx.closePath();
      }
    }
    if (p.fill && p.type !== 'polyline') {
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
