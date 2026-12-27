import { describe, expect, it } from "vitest";
import { functionErrorMessage } from "@/lib/functionError";

const failure = (body: string) => Object.assign(new Error("non-2xx"), { context: new Response(body, { status: 409 }) });

describe("functionErrorMessage", () => {
  it("shows the reason the backend gave", async () => {
    expect(await functionErrorMessage(failure('{"error":"Finalize first"}'), "fallback")).toBe("Finalize first");
  });

  it.each([
    ["a body that is not JSON", failure("<html>")],
    ["a body without a reason", failure("{}")],
    ["a network failure", new Error("offline")],
    ["nothing", null],
  ])("falls back for %s", async (_case, error) => {
    expect(await functionErrorMessage(error, "fallback")).toBe("fallback");
  });
});
