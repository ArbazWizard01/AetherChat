import assert from "node:assert/strict";
import test from "node:test";
import { resolveEndpoints } from "../src/config/endpoints.ts";

test("development works without environment variables", () => {
  assert.deepEqual(resolveEndpoints(undefined, undefined, false), {
    API_BASE_URL: "http://localhost:8080/api", WS_BASE_URL: "ws://localhost:8080/"
  });
});

test("production uses one API prefix and a secure WebSocket endpoint", () => {
  for (const path of ["", "/", "/api/", "/api/api"]) {
    const urls = resolveEndpoints("https://chat.example" + path, undefined, true);
    assert.equal(urls.API_BASE_URL, "https://chat.example/api");
    assert.equal(urls.WS_BASE_URL, "wss://chat.example/api/server");
  }
  assert.equal(resolveEndpoints(undefined, "ws://ws.example/chat", true).WS_BASE_URL, "wss://ws.example/chat");
  assert.throws(() => resolveEndpoints("http://chat.example", undefined, true));
  assert.throws(() => resolveEndpoints(undefined, "wss://ws.example/?token=private", true));
});
