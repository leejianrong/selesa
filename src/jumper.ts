/** Asks the worker for motion (bounce.ts). A newer request ends the work on an older one. */
import type { Reply, Request } from "./bounce.worker.ts";
import type { Manifest, Shape } from "./model/body.ts";
import type { Motion, Move } from "./model/bounce.ts";
import type { Cup } from "./model/softbody.ts";

export function createJumper(manifest: Manifest, bin: ArrayBuffer, done: (motion: Motion) => void, failed: () => void) {
  let worker: Worker | undefined;
  let latest = 0;
  let busy = false;
  const send = (message: Request) => worker!.postMessage(message);
  const cancel = () => {
    latest++;
    // Seconds of work nobody wants: stop it rather than wait for it.
    if (busy) {
      worker!.terminate();
      worker = undefined;
      busy = false;
    }
  };
  return {
    ask(shape: Shape, cups: Cup[] | null, move: Move, hold: number) {
      cancel();
      if (!worker) {
        worker = new Worker(new URL("./bounce.worker.ts", import.meta.url), { type: "module" });
        worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
          busy = false;
          if (data.id === latest) done(data.motion);
        });
        worker.addEventListener("error", () => {
          busy = false;
          failed();
        });
        send({ manifest, bin });
      }
      busy = true;
      send({ id: latest, shape, cups, move, hold });
    },
    cancel,
  };
}
