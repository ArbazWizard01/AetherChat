import type { CSSProperties } from "react";
export function BrandLogo({ wordmark = true, size = 30 }: { wordmark?: boolean; size?: number }) {
  return <span className="brand-logo"><img src="/brand.svg" width={size} height={size} alt={wordmark ? "" : "AetherChat"} />{wordmark && <span>AetherChat<span className="brand-dot">.</span></span>}</span>;
}
export function BotAvatar({ size = 32, generating = false }: { size?: number; generating?: boolean }) {
  return <img className={"bot-avatar-shared" + (generating ? " generating" : "")} style={{ "--avatar-size": size + "px" } as CSSProperties} src="/aetherbot.svg" width={size} height={size} alt="AetherBot" />;
}
