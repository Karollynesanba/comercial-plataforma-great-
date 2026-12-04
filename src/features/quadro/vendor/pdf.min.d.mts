export const GlobalWorkerOptions: { workerSrc: string };
interface Viewport { width: number; height: number }
interface Page {
  getViewport(options: { scale: number }): Viewport;
  render(options: { canvas: HTMLCanvasElement; viewport: Viewport }): { promise: Promise<void>; cancel(): void };
  cleanup(): void;
}
export function getDocument(options: { data: Uint8Array; isEvalSupported: boolean }): {
  promise: Promise<{ numPages: number; getPage(number: number): Promise<Page> }>;
  destroy(): Promise<void>;
};
