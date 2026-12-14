import type { OrderDetailResponse } from "@cucbong/core";
import { describe, expect, it, vi } from "vitest";
import { createSaveQueue, type Inputs } from "./save-queue";

const detail = (version: number) => ({ meta: { version } }) as OrderDetailResponse;
const conflict = new Error("conflict");

function setup(save: (inputs: Inputs, version: number) => Promise<OrderDetailResponse>) {
  const events = { saved: [] as number[], errors: [] as unknown[], conflicts: 0 };
  const queue = createSaveQueue({
    version: 1,
    save,
    onSaved: (d) => events.saved.push(d.meta.version),
    onError: (error) => events.errors.push(error),
    isConflict: (error) => error === conflict,
    onConflict: () => events.conflicts++,
  });
  return { queue, events };
}

describe("createSaveQueue", () => {
  it("saves with the version the previous save returned", async () => {
    const save = vi.fn(async (_inputs: Inputs, version: number) => detail(version + 1));
    const { queue, events } = setup(save);
    await queue.submit({ notes: "a" });
    await queue.submit({ notes: "b" });
    expect(save.mock.calls.map(([, version]) => version)).toEqual([1, 2]);
    expect(events.saved).toEqual([2, 3]);
  });

  it("never runs two saves at once, and the waiting input is the latest one", async () => {
    let release: () => void = () => {};
    let active = 0;
    let most = 0;
    const save = vi.fn(async (_inputs: Inputs, version: number) => {
      active++;
      most = Math.max(most, active);
      await new Promise<void>((resolve) => (release = resolve));
      active--;
      return detail(version + 1);
    });
    const { queue } = setup(save);

    const first = queue.submit({ notes: "1" });
    void queue.submit({ notes: "2" });
    void queue.submit({ notes: "3" });
    release();
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    release();
    await first;

    expect(save.mock.calls.map(([inputs, version]) => [inputs.notes, version])).toEqual([["1", 1], ["3", 2]]);
    expect(most).toBe(1);
  });

  it("flush waits for the running save and does nothing when idle", async () => {
    const { queue, events } = setup(async (_i, version) => detail(version + 1));
    await queue.flush();
    void queue.submit({ notes: "x" });
    await queue.flush();
    expect(events.saved).toEqual([2]);
  });

  it("reports an ordinary failure and can save again afterwards", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(detail(2));
    const { queue, events } = setup(save);
    await expect(queue.submit({ notes: "a" })).rejects.toThrow("offline");
    expect(events.errors).toHaveLength(1);
    await queue.submit({ notes: "a" });
    expect(save.mock.calls.map(([, version]) => version)).toEqual([1, 1]);
    expect(events.saved).toEqual([2]);
  });

  it("stops at a conflict, drops waiting input and refuses more until the page reloads", async () => {
    const save = vi.fn().mockRejectedValue(conflict);
    const { queue, events } = setup(save);
    await expect(queue.submit({ notes: "a" })).rejects.toBe(conflict);
    expect(events.conflicts).toBe(1);
    await expect(queue.submit({ notes: "b" })).rejects.toThrow("reload");
    expect(save).toHaveBeenCalledTimes(1);
    expect(events.errors).toEqual([]);
  });
});
