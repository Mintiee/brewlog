import { afterEach, describe, expect, it, vi } from "vitest";

// A failed status read used to be stored as "unlinked" for the session, so
// every rating after it silently skipped FL. Only a real answer may stick.
describe("ensureFlStatus", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it("keeps a failed read unknown, and asks again next time", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("down", { status: 503 }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ linked: true, journalId: "coffee", journalName: "coffee" }));
    vi.stubGlobal("fetch", fetchMock);
    const { ensureFlStatus, flReady } = await import("./useFlLink");
    expect(await ensureFlStatus()).toBeNull();
    expect(await ensureFlStatus()).toBeNull();
    const s = await ensureFlStatus();
    expect(flReady(s)).toBe(true);
    expect(await ensureFlStatus()).toBe(s); // a real answer is kept
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("stores a real 'not linked' answer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ linked: false }));
    vi.stubGlobal("fetch", fetchMock);
    const { ensureFlStatus, flReady } = await import("./useFlLink");
    expect(flReady(await ensureFlStatus())).toBe(false);
    await ensureFlStatus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
