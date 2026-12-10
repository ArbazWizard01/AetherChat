export function resolveEndpoints(apiUrl: string | undefined, wsUrl: string | undefined, production: boolean) {
  const api = new URL(apiUrl || (production ? "https://aetherchat-backend.vercel.app" : "http://localhost:8080"));
  if (!["https:", "http:"].includes(api.protocol) || (production && api.protocol !== "https:")) {
    throw new Error("VITE_API_URL requires HTTPS in production.");
  }
  api.pathname = api.pathname.replace(/\/+$/, "").replace(/(?:\/api)+$/, "") + "/api";

  const ws = new URL(wsUrl || (api.origin + (production ? "/api/server" : "")));
  if (!["http:", "https:", "ws:", "wss:"].includes(ws.protocol)) throw new Error("Invalid VITE_WS_URL protocol");
  if ([api, ws].some(url => url.username || url.password || url.search || url.hash)) {
    throw new Error("Vite endpoint URLs must contain only a public origin and optional path.");
  }
  ws.protocol = production || ["https:", "wss:"].includes(ws.protocol) ? "wss:" : "ws:";
  return { API_BASE_URL: api.origin + api.pathname, WS_BASE_URL: ws.origin + ws.pathname };
}
