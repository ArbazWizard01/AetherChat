import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { message } from "antd";
import { WS_BASE_URL } from "../config/api";
import { useAuth } from "./AuthContext";

export interface SocketEvent {
  type: string;
  payload?: unknown;
}

interface SocketContextType {
  socket: WebSocket | null;
  sendMessage: (type: string, payload: unknown) => void;
  outgoing: OutgoingMessage[];
  botActivity: Record<string, { conversationId: string; phase: "thinking" | "typing" }>;
  sendChatMessage: (draft: MessageDraft) => boolean;
  acknowledgeMessage: (conversationId: string, clientMsgId: string) => void;
}

type MessageDraft = {
  clientMsgId: string;
  conversationId: string;
  text: string;
  timeStamp: string;
  replyTo?: { id: string; user: string; text: string };
};
type OutgoingMessage = MessageDraft & { status: "PENDING" | "FAILED" };

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, logout, user } = useAuth();
  const [connection, setConnection] = useState<{ token: string; ws: WebSocket } | null>(null);
  const [outgoing, setOutgoing] = useState<OutgoingMessage[]>([]);
  const [botActivity, setBotActivity] = useState<SocketContextType["botActivity"]>({});
  const outbox = useRef(new Map<string, { draft: OutgoingMessage; attemptId: string; timer: ReturnType<typeof setTimeout> }>());
  const socket = connection?.token === token ? connection?.ws ?? null : null;

  const acknowledgeMessage = useCallback((conversationId: string, clientMsgId: string) => {
    const entry = outbox.current.get(clientMsgId);
    if (entry?.draft.conversationId !== conversationId) return;
    clearTimeout(entry.timer);
    outbox.current.delete(clientMsgId);
    setOutgoing(Array.from(outbox.current.values(), item => item.draft));
  }, []);

  const failMessage = useCallback((conversationId: string, clientMsgId: string, attemptId: string | undefined, reason?: string) => {
    const entry = outbox.current.get(clientMsgId);
    if (entry?.draft.conversationId !== conversationId || entry.draft.status !== "PENDING") return;
    if (attemptId && entry.attemptId !== attemptId) return;
    clearTimeout(entry.timer);
    entry.draft = { ...entry.draft, status: "FAILED" };
    setOutgoing(Array.from(outbox.current.values(), item => item.draft));
    if (reason) message.error({ key: `send-${clientMsgId}`, content: reason });
  }, []);

  useEffect(() => {
    if (!token) return;
    let disposed = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let ws: WebSocket;
    const requested = new Set<string>();
    const botTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const endBotActivity = (id: string) => {
      clearTimeout(botTimers.get(id));
      botTimers.delete(id);
      setBotActivity(previous => {
        if (!previous[id]) return previous;
        const next = { ...previous };
        delete next[id];
        return next;
      });
    };
    const clearBotActivity = () => {
      for (const timer of botTimers.values()) clearTimeout(timer);
      botTimers.clear();
      setBotActivity({});
    };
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
    let recovering = false;
    async function recover() {
      if (disposed || recovering) return;
      recovering = true;
      try {
        const response = await axios.get<{ messageIds: string[] }>(API_BASE_URL + "/ai/pending", {
          headers: { Authorization: "Bearer " + token },
        });
        for (const id of response.data.messageIds) if (!disposed) void askBot(id);
      } catch { /* A later reconnect or focus retries recovery; human chat remains available. */ }
      finally { recovering = false; }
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
          const payload = packet.payload as {
            id?: string; userId?: string; isSystem?: boolean; requestsBot?: boolean;
            receiverId?: string; requestId?: string; conversationId?: string; clientMsgId?: string; attemptId?: string;
            text?: string; expiresAt?: number;
          } | undefined;
          if (packet.type === "NEW_MESSAGE" && payload?.userId === user?.id) {
            if (payload?.conversationId && payload.clientMsgId) acknowledgeMessage(payload.conversationId, payload.clientMsgId);
            if (payload?.id && payload.requestsBot && !payload.isSystem) void askBot(payload.id);
          }
          if ((packet.type === "MESSAGE_ERROR" || packet.type === "SECURITY_ALERT") && payload?.conversationId && payload.clientMsgId) {
            failMessage(payload.conversationId, payload.clientMsgId, payload.attemptId, payload.text || "Could not send your message");
          }
          if (packet.type === "FRIEND_REQUEST_RECEIVED" && payload && payload.receiverId === user?.id) {
            message.info({ key: payload.requestId, content: "You received a friend request" });
          }
          if (payload?.requestId && payload.conversationId) {
            const { requestId, conversationId, expiresAt } = payload;
            if (packet.type === "BOT_FINISHED") endBotActivity(requestId);
            if (packet.type === "BOT_THINKING" || packet.type === "BOT_TYPING") {
              const phase = packet.type === "BOT_THINKING" ? "thinking" : "typing";
              clearTimeout(botTimers.get(requestId));
              botTimers.set(requestId, setTimeout(() => endBotActivity(requestId),
                Math.max(0, Math.min(60000, (expiresAt ?? Date.now() + 60000) - Date.now()))));
              setBotActivity(previous => ({ ...previous, [requestId]: { conversationId, phase } }));
            }
          }
        }
      };
      ws.onclose = event => {
        if (disposed) return;
        setConnection(null);
        clearBotActivity();
        for (const { draft, attemptId } of outbox.current.values()) failMessage(draft.conversationId, draft.clientMsgId, attemptId);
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
      clearBotActivity();
      for (const { timer } of outbox.current.values()) clearTimeout(timer);
      outbox.current.clear();
      setOutgoing([]);
    };
  }, [token, logout, user?.id, acknowledgeMessage, failMessage]);

  const sendMessage = useCallback((type: string, payload: unknown) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, payload }));
  }, [socket]);

  const sendChatMessage = useCallback((draft: MessageDraft) => {
    if (socket?.readyState !== WebSocket.OPEN || outbox.current.get(draft.clientMsgId)?.draft.status === "PENDING") return false;
    const { conversationId, clientMsgId, text, replyTo } = draft;
    const attemptId = crypto.randomUUID();
    outbox.current.set(clientMsgId, {
      draft: { ...draft, status: "PENDING" },
      attemptId,
      timer: setTimeout(() => failMessage(conversationId, clientMsgId, attemptId), 15000),
    });
    setOutgoing(Array.from(outbox.current.values(), item => item.draft));
    try {
      sendMessage("SEND_MESSAGE", { conversationId, clientMsgId, attemptId, text, replyTo: replyTo && { id: replyTo.id } });
    } catch {
      failMessage(conversationId, clientMsgId, attemptId);
    }
    return true;
  }, [socket, sendMessage, failMessage]);

  return (
    <SocketContext.Provider value={{ socket, sendMessage, outgoing, sendChatMessage, acknowledgeMessage, botActivity }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error("useSocket requires a SocketProvider");
  return context;
};
