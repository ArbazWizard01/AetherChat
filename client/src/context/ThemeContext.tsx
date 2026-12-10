import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { ConfigProvider, theme as antdTheme } from "antd";
import "../theme.css";

export type ThemePreference = "light" | "dark" | "system";
const ThemeContext = createContext<{ preference: ThemePreference; resolved: "light" | "dark"; setPreference: (value: ThemePreference) => void } | null>(null);
function readPreference(): ThemePreference {
  try { const stored = localStorage.getItem("aether-theme"); if (stored === "light" || stored === "dark") return stored; } catch { /* Storage may be disabled. */ }
  return "system";
}
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const resolved = preference === "system" ? systemDark ? "dark" : "light" : preference;
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    const storage = (event: StorageEvent) => { if (event.key === "aether-theme") setPreference(readPreference()); };
    media.addEventListener("change", update);
    window.addEventListener("storage", storage);
    return () => { media.removeEventListener("change", update); window.removeEventListener("storage", storage); };
  }, []);
  const config = useMemo(() => ({ algorithm: resolved === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: { colorPrimary: "#527ee8", colorBgBase: resolved === "dark" ? "#0b1020" : "#ffffff",
      colorTextBase: resolved === "dark" ? "#e4ebfa" : "#1c2941", borderRadius: 8 } }), [resolved]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    document.documentElement.style.backgroundColor = resolved === "dark" ? "#070a12" : "#f5f7fc";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#070a12" : "#f5f7fc");
    try { localStorage.setItem("aether-theme", preference); } catch { /* Keep the in-session preference. */ }
    ConfigProvider.config({ holderRender: children => <ConfigProvider theme={config}>{children}</ConfigProvider> });
  }, [preference, resolved, config]);
  return <ThemeContext.Provider value={{ preference, resolved, setPreference }}><ConfigProvider theme={config}>{children}</ConfigProvider></ThemeContext.Provider>;
}
// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("ThemeProvider is required");
  return value;
}
