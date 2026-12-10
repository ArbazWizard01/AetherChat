import { resolveEndpoints } from "./endpoints";

export const { API_BASE_URL, WS_BASE_URL } = resolveEndpoints(
  import.meta.env.VITE_API_URL, import.meta.env.VITE_WS_URL, import.meta.env.PROD,
);
