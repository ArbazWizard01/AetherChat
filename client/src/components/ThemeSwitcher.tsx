import { useEffect, useRef, useState } from "react";
import { Moon, Sun, SunMoon, ChevronDown, Check } from "lucide-react";

import { useTheme, type ThemePreference } from "../context/ThemeContext";

const themeOptions = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: SunMoon },
] as const;

export function ThemeSwitcher() {
  const { preference, setPreference } = useTheme();

  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const activeTheme =
    themeOptions.find((item) => item.value === preference) ?? themeOptions[2];

  const ActiveIcon = activeTheme.icon;

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const handleSelect = (value: ThemePreference) => {
    setPreference(value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      className="theme-switcher"
      ref={containerRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`theme-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label={`Color theme: ${activeTheme.label}`}
        aria-expanded={isOpen}
      >
        <ActiveIcon size={16} aria-hidden="true" />

        <span className="theme-trigger-label">{activeTheme.label}</span>

        <ChevronDown
          size={14}
          className={`theme-chevron ${isOpen ? "rotated" : ""}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="theme-dropdown" role="group" aria-label="Appearance">
          <div className="theme-dropdown-heading">Appearance</div>

          {themeOptions.map((option) => {
            const OptionIcon = option.icon;
            const isSelected = preference === option.value;

            return (
              <button
                key={option.value}
                type="button"
                className={`theme-option ${isSelected ? "selected" : ""}`}
                aria-pressed={isSelected}
                onClick={() => handleSelect(option.value)}
              >
                <OptionIcon size={16} aria-hidden="true" />

                <span>{option.label}</span>

                {isSelected && (
                  <Check
                    size={15}
                    className="theme-option-check"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
