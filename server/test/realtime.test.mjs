import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import WebSocket from "ws";

const database = process.env.TEST_DATABASE_URL;
const origin = "http://localhost:5173";

test("two instances share contacts, presence, receipts and persisted chat history", {
  skip: !database && "Set TEST_DATABASE_URL to a migrated disposable database", timeout: 60000,
}, async t => {
  const secret = randomUUID();
  async function start() {
    const child = fork(new URL("./test-server.mjs", import.meta.url), [], { env: {
      ...process.env, NODE_ENV: "test", VERCEL: "", DOTENV_CONFIG_PATH: ".env.test-unused",
      DATABASE_URL: database, DIRECT_URL: process.env.TEST_DIRECT_URL || database,
      JWT_SECRET: secret, FRONTEND_URL: origin, GEMINI_API_KEY: " ",
    } });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    const [port] = await once(child, "message");
    return { base: "http://127.0.0.1:" + port, child };
  }
  async function request(host, path, { token, body, method = body ? "POST" : "GET", status = 200 } = {}) {
    const res = await fetch(host.base + "/api" + path, { method,
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: body && JSON.stringify(body) });
    assert.equal(res.status, status, method + " " + path);
    return res.json();
  }
  async function connect(host, token) {
    const ws = new WebSocket(host.base.replace("http:", "ws:") + "/api/server", ["aetherchat", token], { origin });
    const inbox = [];
    ws.on("message", bytes => inbox.push(JSON.parse(bytes)));
    t.after(() => ws.terminate());
    async function wait(type, predicate = () => true) {
      for (let retry = 0; retry < 250; retry++) {
        const index = inbox.findIndex(e => e.type === type && predicate(e.payload));
        if (index >= 0) return inbox.splice(index, 1)[0].payload;
        await delay(20);
      }
      assert.fail("Timed out waiting for " + type);
    }
    await wait("READY");
    return { ws, wait, inbox, send: (type, payload) => ws.send(JSON.stringify({ type, payload })) };
  }

  const [a, b] = await Promise.all([start(), start()]);
  const health = await fetch(a.base + "/health", { headers: { Origin: origin } });
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("access-control-allow-origin"), origin);
  const disallowed = await fetch(a.base + "/health", { headers: { Origin: "https://invalid.example" } });
  assert.equal(disallowed.headers.get("access-control-allow-origin"), null);
  const people = await Promise.all(["alice", "bob", "cara"].map(async prefix => {
    const username = prefix + randomUUID();
    const credentials = { username, email: username + "@example.invalid", password: randomUUID() };
    const { user } = await request(a, "/auth/register", { body: credentials, status: 201 });
    const { token } = await request(b, "/auth/login", { body: { identifier: user.email, password: credentials.password } });
    assert.equal((await request(a, "/auth/me", { token })).user.id, user.id);
    return { ...user, token };
  }));
  const [alice, bob, cara] = people;
  const invalid = new WebSocket(a.base.replace("http:", "ws:") + "/api/server", ["aetherchat", "invalid"], { origin });
  assert.equal((await once(invalid, "close"))[0], 4003);
  const blocked = new WebSocket(a.base.replace("http:", "ws:") + "/api/server", ["aetherchat", alice.token], { origin: "https://unlisted.example" });
  const [, response] = await once(blocked, "unexpected-response");
  assert.equal(response.statusCode, 403);
  response.resume();
  assert.ok((await request(a, "/contacts/search?q=" + bob.username, { token: alice.token })).users.some(u => u.id === bob.id));
  const contactA = await connect(a, alice.token);
  const contactB = await connect(b, bob.token);
  await request(a, "/contacts/requests/send", { token: alice.token, body: { receiverId: bob.id }, status: 201 });
  await contactB.wait("FRIEND_REQUEST_RECEIVED");
  await request(b, "/contacts/requests/send", { token: bob.token, body: { receiverId: alice.id }, status: 409 });
  const pending = await request(b, "/contacts/pending", { token: bob.token });
  const { conversationId } = await request(b, "/contacts/requests/respond", {
    token: bob.token, body: { requestId: pending.incoming[0].id, action: "ACCEPT" } });
  await contactA.wait("FRIEND_REQUEST_ACCEPTED");
  await contactB.wait("FRIEND_REQUEST_ACCEPTED");
  for (const contact of [contactA, contactB]) await contact.wait("CONVERSATIONS_CHANGED", event => event.conversationId === conversationId);
  assert.ok((await request(a, "/conversations", { token: alice.token })).some(item => item.id === conversationId));
  const { users: [bot] } = await request(a, "/contacts/search?q=AetherBot", { token: alice.token });
  const [botChat, duplicateBotChat] = await Promise.all([a, b].map(host =>
    request(host, "/contacts/requests/send", { token: alice.token, body: { receiverId: bot.id } })));
  assert.equal(botChat.conversationId, duplicateBotChat.conversationId);
  await contactA.wait("CONVERSATIONS_CHANGED", event => event.conversationId === botChat.conversationId);
  assert.equal((await request(a, "/conversations", { token: alice.token })).filter(item => item.id === botChat.conversationId).length, 1);

  const links = {
    githubUrl: "https://github.com/aether-test",
    linkedinUrl: "https://www.linkedin.com/in/aether-test",
    instagramUrl: "https://instagram.com/aether-test",
    websiteUrl: "https://aether-test.example/portfolio",
  };
  const profile = { username: alice.username, email: alice.email, ...links };
  const saved = await request(a, "/users/profile", { token: alice.token, method: "PATCH",
    body: { ...profile, websiteUrl: "aether-test.example/portfolio" } });
  const refreshed = await request(b, "/auth/me", { token: alice.token });
  const peerProfile = await request(b, "/conversations/" + conversationId + "/peer", { token: bob.token });
  for (const [field, value] of Object.entries(links)) {
    assert.equal(saved.user[field], value);
    assert.equal(refreshed.user[field], value);
    assert.equal(peerProfile.peer[field], value);
  }
  await request(a, "/users/profile", { token: alice.token, method: "PATCH", body: { ...profile, websiteUrl: "ftp://example.com" }, status: 400 });
  const cleared = Object.fromEntries(Object.keys(links).map(field => [field, ""]));
  await request(a, "/users/profile", { token: alice.token, method: "PATCH", body: { ...profile, ...cleared } });
  const afterRemoval = await request(b, "/auth/me", { token: alice.token });
  for (const field of Object.keys(links)) assert.equal(afterRemoval.user[field], null);
  const contactC = await connect(b, cara.token);
  await request(a, "/contacts/requests/send", { token: alice.token, body: { receiverId: cara.id }, status: 201 });
  const invite = await contactC.wait("FRIEND_REQUEST_RECEIVED");
  await request(b, "/contacts/requests/respond", { token: cara.token, body: { requestId: invite.requestId, action: "DECLINE" } });
  await contactA.wait("FRIEND_REQUEST_REJECTED");
  await contactC.wait("FRIEND_REQUEST_REJECTED");
  contactC.ws.close();
  contactA.ws.close(); contactB.ws.close();
  await Promise.all([once(contactA.ws, "close"), once(contactB.ws, "close")]);
  await delay(100);
  const path = "/conversations/" + conversationId;
  await request(a, path + "/messages", { token: cara.token, status: 403 });
  await request(a, path + "/read", { token: cara.token, method: "PATCH", body: {}, status: 403 });

  const sender = await connect(a, alice.token);
  sender.send("JOIN_ROOM", { conversationId: randomUUID() });
  const deniedJoin = await sender.wait("SECURITY_ALERT");
  assert.equal(deniedJoin.clientMsgId, undefined);
  sender.send("JOIN_ROOM", { conversationId: botChat.conversationId });
  await sender.wait("MESSAGES_READ", event => event.conversationId === botChat.conversationId);
  sender.send("LEAVE_ROOM", { conversationId: botChat.conversationId });
  sender.send("JOIN_ROOM", { conversationId });
  await sender.wait("MESSAGES_READ", event => event.conversationId === conversationId);
  assert.ok(!sender.inbox.some(event => ["MESSAGE_ERROR", "NEW_MESSAGE"].includes(event.type)));
  sender.send("SEND_MESSAGE", { conversationId, text: "offline", clientMsgId: "first",
    attemptId: "failed-attempt", replyTo: { id: randomUUID() } });
  assert.deepEqual(await sender.wait("MESSAGE_ERROR"), { conversationId, clientMsgId: "first", attemptId: "failed-attempt" });
  sender.send("SEND_MESSAGE", { conversationId, text: "offline", clientMsgId: "first", attemptId: "retry" });
  const sent = await sender.wait("NEW_MESSAGE");
  assert.equal(sent.status, "SENT");
  sender.send("SEND_MESSAGE", { conversationId, text: "offline", clientMsgId: "first" });
  assert.equal((await sender.wait("NEW_MESSAGE")).id, sent.id);
  let peer = await connect(b, bob.token);
  await sender.wait("MESSAGES_DELIVERED", e => e.userId === bob.id);
  await sender.wait("ONLINE_USERS", e => e.users.includes(bob.username));
  sender.send("SEND_MESSAGE", { conversationId, text: "delivered" });
  assert.equal((await peer.wait("NEW_MESSAGE")).status, "DELIVERED");
  peer.send("JOIN_ROOM", { conversationId });
  await sender.wait("MESSAGES_READ", e => e.userId === bob.id);
  peer.send("TYPING_START", { conversationId });
  await sender.wait("USER_TYPING", e => e.username === bob.username);
  sender.send("SEND_MESSAGE", { conversationId, text: "x".repeat(9000), replyTo: { id: sent.id } });
  const long = await peer.wait("NEW_MESSAGE", e => e.text.length === 9000);
  assert.equal(long.status, "READ");
  assert.equal(long.replyTo.id, sent.id);
  const { id: group } = await request(a, "/conversations", { token: alice.token, status: 201,
    body: { isGroup: true, name: "Smoke group", memberIds: [bob.id, cara.id] } });
  const third = await connect(b, cara.token);
  sender.send("JOIN_ROOM", { conversationId: group });
  third.send("JOIN_ROOM", { conversationId: group });
  await sender.wait("MESSAGES_READ", e => e.conversationId === group && e.userId === cara.id);
  sender.send("SEND_MESSAGE", { conversationId: group, text: "group hello \u{1F600}" });
  for (const client of [peer, third]) assert.equal((await client.wait("NEW_MESSAGE", e => e.text === "group hello \u{1F600}")).conversationId, group);
  const groupList = await request(b, "/conversations", { token: bob.token });
  assert.ok(groupList.find(item => item.id === group).unreadCount > 0);
  third.send("SEND_MESSAGE", { conversationId: group, text: "@AetherBot hello" });
  const trigger = await third.wait("NEW_MESSAGE", e => e.text === "@AetherBot hello");
  await request(b, "/messages/" + trigger.id + "/ai", { token: cara.token, body: {} });
  await third.wait("NEW_MESSAGE", e => e.user === "AetherBot" && e.text.includes("not configured"));

  peer.ws.close();
  await once(peer.ws, "close");
  await sender.wait("ONLINE_USERS", e => e.conversationId === conversationId && !e.users.includes(bob.username));
  peer = await connect(a, bob.token);
  peer.send("JOIN_ROOM", { conversationId });
  await peer.wait("MESSAGES_READ", e => e.conversationId === conversationId);
  const history = await request(a, path + "/messages?limit=1", { token: bob.token });
  assert.equal(history.messages[0].id, long.id);
  const older = await request(b, path + "/messages?limit=1&cursor=" + history.nextCursor, { token: bob.token });
  assert.equal(older.messages[0].text, "delivered");
  await request(b, "/messages/" + sent.id + "/pin", { token: bob.token, body: { isPinned: true } });
  await request(a, "/messages/" + sent.id + "/reactions", { token: bob.token, body: { emoji: "like" } });
  await peer.wait("MESSAGE_UPDATED", e => e.id === sent.id && e.isPinned && e.reactions.like?.includes(bob.username));
  const afterRestart = await start();
  const persisted = await request(afterRestart, path + "/messages", { token: alice.token });
  assert.ok(persisted.messages.some(m => m.id === sent.id && m.status === "READ"));
  assert.equal(persisted.messages.filter(m => m.clientMsgId === "first").length, 1);
});
