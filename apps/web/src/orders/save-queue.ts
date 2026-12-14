import type { OrderDetailResponse, UpdateOrderInputsRequest } from "@cucbong/core";

export type Inputs = Omit<UpdateOrderInputsRequest, "expectedVersion">;

export interface SaveQueueOptions {
  version: number;
  save: (inputs: Inputs, expectedVersion: number) => Promise<OrderDetailResponse>;
  onSaved: (detail: OrderDetailResponse) => void;
  onError: (error: unknown) => void;
  // True when the error means someone else saved first; the queue then stops until the page reloads.
  isConflict: (error: unknown) => boolean;
  onConflict: () => void;
}

// Saves one at a time, each with the version the previous save returned, so a fast typist never
// sends two saves with the same version (which would look like someone else's edit). While a save
// runs, newer input replaces the waiting one: only the latest form values matter.
export function createSaveQueue(options: SaveQueueOptions) {
  let version = options.version;
  let waiting: Inputs | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;

  async function drain(): Promise<void> {
    while (waiting !== undefined && !stopped) {
      const inputs = waiting;
      waiting = undefined;
      try {
        const detail = await options.save(inputs, version);
        version = detail.meta.version;
        options.onSaved(detail);
      } catch (error) {
        if (options.isConflict(error)) {
          stopped = true;
          waiting = undefined;
          options.onConflict();
        } else {
          options.onError(error);
        }
        throw error;
      }
    }
  }

  return {
    submit(inputs: Inputs): Promise<void> {
      if (stopped) return Promise.reject(new Error("The order changed; reload it first"));
      waiting = inputs;
      running ??= drain().finally(() => {
        running = undefined;
      });
      return running;
    },
    // Resolves when everything submitted so far is saved; rejects if a save failed.
    async flush(): Promise<void> {
      await running;
    },
  };
}
