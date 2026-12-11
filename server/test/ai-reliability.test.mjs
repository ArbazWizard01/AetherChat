import test from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
const database = process.env.TEST_DATABASE_URL;
test("AI requests deduplicate across instances, isolate users and handle provider failures", {
  skip: !database && "Requires disposable TEST_DATABASE_URL", timeout:120000,
}, async t => {
  const secret=randomUUID();
  async function start() {
    const child=fork(new URL("./ai-mock-server.mjs",import.meta.url),[],{env:{
      ...process.env, DATABASE_URL:database,DIRECT_URL:database,DATABASE_URL_UNPOOLED:database,
      JWT_SECRET:secret,GEMINI_API_KEY:"test-placeholder",VERCEL:"",NODE_ENV:"test",
      GEMINI_API_KEY_FALLBACK:"fallback-placeholder",GEMINI_MODEL_FALLBACK:"mock-fallback",
      FRONTEND_URL:"http://localhost:5173",DOTENV_CONFIG_PATH:".env.test-unused",
    },silent:true});
    child.stderr.resume(); child.stdout.resume();
    t.after(()=>child.kill());
    const [{port}]=await once(child,"message");
    return {child,base:"http://127.0.0.1:"+port};
  }
  const [a,b]=await Promise.all([start(),start()]);
  async function api(host,path,token,body) {
    const res=await fetch(host.base+"/api"+path,{method:body?"POST":"GET",
      headers:{"content-type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body&&JSON.stringify(body)});
    return {status:res.status,body:await res.json()};
  }
  async function person() {
    const name="ai-test-"+randomUUID();
    const {body:{token}}=await api(a,"/auth/register",null,{username:name,email:name+"@example.invalid",password:randomUUID()});
    const {body:{users}}=await api(a,"/contacts/search?q=AetherBot",token);
    const {body:{conversationId}}=await api(a,"/contacts/requests/send",token,{receiverId:users.find(u=>u.username==="AetherBot").id});
    const ws=new WebSocket(a.base.replace("http:","ws:")+"/api/server",["aetherchat",token],{origin:"http://localhost:5173"});
    const events=[];
    ws.on("message",raw=>events.push(JSON.parse(raw)));
    t.after(()=>ws.terminate());
    await new Promise(resolve=>ws.on("message",raw=>{if(JSON.parse(raw).type==="READY")resolve();}));
    async function send(text, clientMsgId=randomUUID()) {
      const ack=new Promise(resolve=>{
        const handler=raw=>{const event=JSON.parse(raw);if(event.type==="NEW_MESSAGE"&&event.payload.clientMsgId===clientMsgId){ws.off("message",handler);resolve(event.payload);}};
        ws.on("message",handler);
      });
      ws.send(JSON.stringify({type:"SEND_MESSAGE",payload:{conversationId,text,clientMsgId}}));
      return ack;
    }
    ws.send(JSON.stringify({type:"JOIN_ROOM",payload:{conversationId}}));
    return {token,conversationId,send,events};
  }
  const [alice,bob]=await Promise.all([person(),person()]);
  const source=await alice.send("@AetherBot retry-504 "+randomUUID(),"dedup");
  assert.equal((await alice.send(source.text,"dedup")).id,source.id);
  assert.equal(source.requestsBot,true);
  const results=await Promise.all([api(a,"/messages/"+source.id+"/ai",alice.token,{}),api(b,"/messages/"+source.id+"/ai",alice.token,{})]);
  assert.ok(results.some(r=>r.body.status==="completed"));
  assert.ok(results.some(r=>r.body.status==="already_requested"));
  const history=await api(a,"/conversations/"+alice.conversationId+"/messages",alice.token);
  assert.equal(history.body.messages.filter(m=>m.replyTo?.id===source.id).length,1);
  assert.ok(!history.body.messages.find(m=>m.replyTo?.id===source.id).text.includes("hidden thought"));
  await new Promise(resolve=>setTimeout(resolve,200));
  const activity = alice.events.filter(event => event.payload?.messageId === source.id && event.type.startsWith("BOT_"));
  assert.deepEqual(activity.map(event=>event.type),["BOT_THINKING","BOT_TYPING","BOT_FINISHED"]);
  assert.equal(new Set(activity.map(event=>event.payload.requestId)).size,1);
  assert.ok(bob.events.every(event=>event.payload?.conversationId!==alice.conversationId));
  assert.equal((await api(b,"/messages/"+source.id+"/ai",bob.token,{})).status,404);
  const messages=await Promise.all([alice.send("simultaneous-A "+randomUUID()),bob.send("simultaneous-B "+randomUUID())]);
  const simultaneous=await Promise.all(messages.map((m,i)=>api(i?a:b,"/messages/"+m.id+"/ai",i?bob.token:alice.token,{})));
  assert.ok(simultaneous.every(r=>r.body.status==="completed"));
  for (const kind of ["auth-error","quota-error","network-error","bad-request"]) {
    const msg=await bob.send(kind);
    const answer=await api(a,"/messages/"+msg.id+"/ai",bob.token,{});
    assert.equal(answer.body.status,["network-error","auth-error"].includes(kind)?"completed":"unavailable");
  }
  const timeout=await alice.send("timeout-error");
  assert.equal((await api(b,"/messages/"+timeout.id+"/ai",alice.token,{})).body.status,"unavailable");
  // Admission limits are shared across both servers, independent of provider outcomes.
  const carol=await person();
  for(let n=0;n<7;n++){
    const msg=await carol.send("rate-"+n);
    const answer=await api(n%2?a:b,"/messages/"+msg.id+"/ai",carol.token,{});
    assert.equal(answer.status,n<6?200:429);
  }
});
