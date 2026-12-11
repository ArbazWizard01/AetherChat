// Preserve certificate and hostname verification for Neon when pg changes its SSL defaults.
export function secureDatabaseUrl(value: string): string {
  const url = new URL(value);
  if (url.hostname.endsWith(".neon.tech")) {
    url.searchParams.set("sslmode", "verify-full");
    url.searchParams.delete("uselibpqcompat");
  }
  return url.toString();
}
