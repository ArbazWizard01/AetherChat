import { useLayoutEffect } from "react";
// Scope document locking to authenticated screens; landing-page scroll stays native.
export function useAppViewport() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add("app-viewport");
    const viewport = window.visualViewport;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (viewport && viewport.scale !== 1) return;
        root.style.setProperty("--app-height", (viewport?.height ?? window.innerHeight) + "px");
        root.style.setProperty("--app-top", (viewport?.offsetTop ?? 0) + "px");
      });
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      root.classList.remove("app-viewport");
      root.style.removeProperty("--app-height");
      root.style.removeProperty("--app-top");
    };
  }, []);
}
