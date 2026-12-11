import test from "node:test";
import assert from "node:assert/strict";
import { AI_FAILURES, buildContext, retryable, retryDelay, classifyFailure, nextProvider } from "../dist/src/lib/aiPolicy.js";
import { secureDatabaseUrl } from "../dist/src/lib/databaseUrl.js";
test("retry only transient failures and distinguish upstream deadlines", () => {
  for (const code of [429,500,502,503,504,undefined]) assert.equal(retryable(code),true);
  for (const code of [400,401,403,404]) assert.equal(retryable(code),false);
  assert.equal(classifyFailure(504), "provider_deadline");
  assert.equal(classifyFailure(undefined,true), "client_timeout");
  assert.equal(classifyFailure(403), "authentication");
});
test("exponential jitter honors Retry-After seconds and HTTP dates", () => {
  assert.equal(retryDelay(1,null,0,0),500);
  assert.equal(retryDelay(3,null,0,1),2500);
  assert.equal(retryDelay(1,"10",0,0),10000);
  assert.equal(retryDelay(1,"Thu, 01 Jan 1970 00:00:10 GMT",0,0),10000);
  assert.equal(retryDelay(1,"nonsense",0,0),500);
});
test("backup targets are reserved for recoverable key, model and availability failures", () => {
  for (const status of [401, 404, 503, 504]) assert.equal(nextProvider(status,false,false,true,true,null), "fallback");
  assert.equal(nextProvider(400,true,false,true,false,null), "fallback");
  assert.equal(nextProvider(400,false,false,true,true,null), "stop");
  assert.equal(nextProvider(403,false,false,true,true,null), "stop");
  assert.equal(nextProvider(429,false,false,true,true,null), "stop");
  assert.equal(nextProvider(429,false,false,true,true,"2"), "retry");
  assert.equal(nextProvider(401,false,true,true,true,null), "stop");
});
test("context is bounded and excludes previous AI errors", () => {
  const history = [{ text:AI_FAILURES[1],user:{username:"AetherBot"} },
    ...Array.from({length:20},()=>({text:"x".repeat(2000),user:{username:"Alice"}}))];
  const context = buildContext(history,"@AetherBot "+"z".repeat(10000));
  assert.ok(context.length < 9000);
  assert.ok(!context.includes(AI_FAILURES[1]));
  assert.ok(!context.includes("@AetherBot"));
});
test("Neon URLs explicitly verify certificates without changing local DBs", () => {
  const url = new URL(secureDatabaseUrl("postgresql://example:placeholder@branch.neon.tech/db?sslmode=require&uselibpqcompat=true"));
  assert.equal(url.searchParams.get("sslmode"),"verify-full");
  assert.equal(url.searchParams.has("uselibpqcompat"),false);
  assert.equal(new URL(secureDatabaseUrl("postgresql://localhost/db")).searchParams.has("sslmode"),false);
});
