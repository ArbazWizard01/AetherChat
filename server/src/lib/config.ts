import "dotenv/config";

export function required(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`${name} is required`);
  return value;
}

export const jwtSecret = required("JWT_SECRET");
const production = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
const configured = production ? required("FRONTEND_URL") : process.env.FRONTEND_URL;
export const origins = new Set((configured || "").split(",").filter(Boolean).map(value => {
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol) || (production && url.protocol !== "https:") ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("FRONTEND_URL must contain frontend origins only (HTTPS in production)");
  }
  return url.origin;
}));
if (!production) {
  origins.add("http://localhost:5173");
  origins.add("http://127.0.0.1:5173");
}
