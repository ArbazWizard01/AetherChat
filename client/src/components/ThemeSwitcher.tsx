import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme, type ThemePreference } from "../context/ThemeContext";
export function ThemeSwitcher() {
  const { preference, setPreference } = useTheme();
  const Icon = preference === "system" ? Monitor : preference === "dark" ? Moon : Sun;
  return <label className="theme-switcher"><Icon size={15} aria-hidden="true" /><select aria-label="Color theme" value={preference} onChange={e => setPreference(e.target.value as ThemePreference)}><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></label>;
}
