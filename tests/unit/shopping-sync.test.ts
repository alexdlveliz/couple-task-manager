import { afterEach, describe, expect, it, vi } from "vitest";
import { createShoppingRefreshController } from "../../src/client/shopping-refresh";

afterEach(() => vi.useRealTimers());
describe("shopping refresh controller", () => {
  it("polls only while visible, backs off after errors and resumes on return", async () => {
    vi.useFakeTimers();
    let visible = true;
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ revision: 1, collections: [] });
    const updates: number[] = [];
    const controller = createShoppingRefreshController({
      read,
      visible: () => visible,
      online: () => true,
      onSnapshot: (s) => updates.push(s.revision),
      onState: () => {},
    });
    await controller.refresh();
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3999);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(updates).toEqual([1]);
    visible = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(read).toHaveBeenCalledTimes(2);
    visible = true;
    await controller.refresh();
    expect(read).toHaveBeenCalledTimes(3);
    controller.stop();
    await vi.advanceTimersByTimeAsync(30000);
    expect(read).toHaveBeenCalledTimes(3);
  });
  it("uses one in-flight request, rejects older snapshots and ignores late results after stop", async () => {
    let resolve!: (value: { revision: number; collections: [] }) => void;
    const read = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      )
      .mockResolvedValue({ revision: 1, collections: [] });
    const updates: number[] = [];
    const controller = createShoppingRefreshController({
      read,
      visible: () => true,
      online: () => true,
      onSnapshot: (s) => updates.push(s.revision),
      onState: () => {},
    });
    const first = controller.refresh();
    const second = controller.refresh(2);
    expect(read).toHaveBeenCalledTimes(1);
    resolve({ revision: 2, collections: [] });
    await Promise.all([first, second]);
    expect(updates).toEqual([2]);
    controller.stop();
  });
  it("does not publish a response received after stopping", async () => {
    let resolve!: (value: { revision: number; collections: [] }) => void;
    const updates: number[] = [];
    const controller = createShoppingRefreshController({
      read: () =>
        new Promise((done) => {
          resolve = done;
        }),
      visible: () => true,
      online: () => true,
      onSnapshot: (snapshot) => {
        updates.push(snapshot.revision);
      },
      onState: () => {},
    });
    const pending = controller.refresh();
    controller.stop();
    resolve({ revision: 1, collections: [] });
    await pending;
    expect(updates).toEqual([]);
  });
});
