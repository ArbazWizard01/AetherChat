import { setTimeout as sleep } from "node:timers/promises";
const realFetch = globalThis.fetch;
let calls = 0;
const counts = new Map();
globalThis.fetch = async (url, init) => {
  if (!String(url).includes("generativelanguage.googleapis.com")) return realFetch(url,init);
  calls++;
  const body = JSON.parse(init.body);
  const prompt = body.contents.map(c => c.parts.map(p => p.text || "").join("")).join("");
  const current = prompt.split("Current message:\n").at(-1);
  const attempt = (counts.get(current) || 0) + 1;
  counts.set(current,attempt);
  const key = new Headers(init.headers).get("x-goog-api-key");
  if (current.includes("auth-error") && key !== "fallback-placeholder") {
    return new Response(JSON.stringify({error:{code:403,message:"test auth",details:[{reason:"API_KEY_INVALID"}]}}),
      {status:403,headers:{"content-type":"application/json"}});
  }
  if (current.includes("quota-error")) return new Response(JSON.stringify({error:{code:429,message:"test quota"}}),{status:429,headers:{"retry-after":"120"}});
  if (current.includes("bad-request")) return new Response(JSON.stringify({error:{code:400,message:"invalid request"}}),{status:400});
  if (current.includes("retry-504") && attempt === 1) return new Response(JSON.stringify({error:{code:504,message:"test deadline"}}),{status:504});
  if (current.includes("network-error") && attempt === 1) throw new TypeError("fetch failed");
  if (current.includes("timeout-error")) await sleep(30000, undefined, {signal:init.signal});
  const chunkDelay = current.includes("browser-lifecycle") ? 450 : 80;
  if (current.includes("browser-lifecycle")) await sleep(chunkDelay);
  const encode = candidate => new TextEncoder().encode("data: "+JSON.stringify({candidates:[candidate]})+"\n\n");
  return new Response(new ReadableStream({
    async start(controller) {
      controller.enqueue(encode({content:{parts:[{text:"Mock reply "},{text:"hidden thought",thought:true}],role:"model"}}));
      await sleep(chunkDelay);
      controller.enqueue(encode({content:{parts:[{text:current.slice(0,40)}],role:"model"},finishReason:"STOP"}));
      controller.close();
    },
  }),{status:200,headers:{"content-type":"text/event-stream"}});
};
process.on("message", msg => { if (msg === "stats") process.send({calls}); });
const {default: server} = await import("../dist/src/index.js");
server.listen(0,"127.0.0.1",()=>process.send({port:server.address().port}));
