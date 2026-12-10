/**
 * `window.devicePixelRatio` where it exists (browsers), otherwise `fallback`
 * (Node, workers without a screen).
 */
export function devicePixelRatioOr(fallback: number): number {
  const ratio: unknown = Reflect.get(globalThis, 'devicePixelRatio');
  return typeof ratio === 'number' ? ratio : fallback;
}

/** Does nothing; a placeholder for callbacks that are set later. */
export function noop(): void {
  // intentionally empty
}
