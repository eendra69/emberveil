/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  renderer: { calls: number; triangles: number; geometries: number; textures: number };
  canvas: { clientWidth: number; clientHeight: number; width: number; height: number; dpr: number };
  [key: string]: unknown;
}

interface ThreeGameTestHooks {
  seed(value: number): unknown;
  setState(name: string): { state: string } | Promise<{ state: string }>;
  setPausedForScreenshot(paused: boolean): unknown;
  setReducedMotion(enabled: boolean): unknown;
  hideDebugUi(hidden: boolean): unknown;
  [key: string]: unknown;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
