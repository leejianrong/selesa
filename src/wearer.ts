/** Asks the worker for worn bodies. Only the newest request is worth finishing. */
import type { Manifest, Shape } from "./model/body.ts";
import type { Reply, Request } from "./wear.worker.ts";

export function createWearer(manifest: Manifest, bin: ArrayBuffer, done: (reply: Reply) => void, failed: () => void) {
  let worker: Worker | undefined;
  let latest = 0;
  let busy = false;
  let waiting: Shape | undefined;
  const send = (message: Request) => worker!.postMessage(message);
  const run = (shape: Shape) => {
    busy = true;
    send({ id: latest, shape });
  };
  const start = () => {
    worker = new Worker(new URL("./wear.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      busy = false;
      if (waiting) run(waiting);
      else if (data.id === latest) done(data);
      waiting = undefined;
    });
    worker.addEventListener("error", () => {
      busy = false;
      failed();
    });
    send({ manifest, bin });
  };
  return {
    ask(shape: Shape) {
      if (!worker) start();
      latest++;
      if (busy) waiting = shape;
      else run(shape);
    },
    /** Whatever is on its way is no longer wanted. */
    cancel() {
      latest++;
      waiting = undefined;
    },
  };
}
