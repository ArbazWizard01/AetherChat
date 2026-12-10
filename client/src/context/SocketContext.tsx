import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { message } from "antd";
import { WS_BASE_URL } from "../config/api";
import { useAuth } from "./AuthContext";

export interface SocketEvent {
  type: string;
  payload?: unknown;
}

interface SocketContextType {
  socket: WebSocket | null;
  isConnected: boolean;
  sendMessage: (type: string, payload: unknown) => void;
  lastEvent: SocketEvent | null;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, logout, user } = useAuth();
  const [connection, setConnection] = useState<{ token: string; ws: WebSocket } | null>(null);
  const [lastEvent, setLastEvent] = useState<SocketEvent | null>(null);
  const socket = connection?.token === token ? connection?.ws ?? null : null;

  useEffect(() => {
    if (!token) return;
    let disposed = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let ws: WebSocket;
    const requested = new Set<string>();
    async function askBot(id: string) {
      if (requested.has(id)) return;
      requested.add(id);
      try {
        await axios.post(API_BASE_URL + "/messages/" + encodeURIComponent(id) + "/ai", {}, {
          headers: { Authorization: "Bearer " + token }, timeout: 95000,
        });
      } catch (error) {
        if (!disposed) message.warning({ key: "ai-request", content:
          axios.isAxiosError(error) && error.response?.status === 429
            ? "Please wait a minute before asking AetherBot again."
            : "Your message was sent, but AetherBot could not finish. Try again shortly." });
      } finally { requested.delete(id); }
    }
    async function recover() {
      if (disposed) return;
      try {
        const response = await axios.get<{ messageIds: string[] }>(API_BASE_URL + "/ai/pending", {
          headers: { Authorization: "Bearer " + token },
        });
        for (const id of response.data.messageIds) if (!disposed) void askBot(id);
      } catch { /* A later reconnect or focus retries recovery; human chat remains available. */ }
    }
    const onVisible = () => { if (document.visibilityState === "visible") void recover(); };
    document.addEventListener("visibilitychange", onVisible);

    function connect() {
      ws = new WebSocket(WS_BASE_URL, ["aetherchat", token!]);
      ws.onmessage = event => {
        if (disposed) return;
        const packet: SocketEvent = JSON.parse(event.data);
        if (packet.type === "READY") {
          attempts = 0;
          setConnection({ token: token!, ws });
          void recover();
        } else {
          const saved = packet.payload as { id?: string; userId?: string; isSystem?: boolean; requestsBot?: boolean } | undefined;
          if (packet.type === "NEW_MESSAGE" && saved?.id && saved.userId === user?.id && saved.requestsBot && !saved.isSystem) void askBot(saved.id);
          const payload = packet.payload as { receiverId?: string; requestId?: string } | undefined;
          if (packet.type === "FRIEND_REQUEST_RECEIVED" && payload && payload.receiverId === user?.id) {
            message.info({ key: payload.requestId, content: "You received a friend request" });
          }
          setLastEvent(packet);
        }
      };
      ws.onclose = event => {
        if (disposed) return;
        setConnection(null);
        if (event.code === 4001 || event.code === 4003) {
          logout();
          return;
        }
        const delay = Math.min(30000, 1000 * 2 ** attempts) + Math.random() * 500;
        attempts++;
        timer = setTimeout(connect, delay);
      };
    }

    connect();
    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      ws.close(1000, "Session ended");
    };
  }, [token, logout, user?.id]);

  const sendMessage = useCallback((type: string, payload: unknown) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, payload }));
  }, [socket]);

  return (
    <SocketContext.Provider value={{ socket, isConnected: !!socket, sendMessage, lastEvent }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error("useSocket requires a SocketProvider");
  return context;
};
