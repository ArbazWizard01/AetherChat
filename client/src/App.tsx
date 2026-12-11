import { useAppViewport } from "./hooks/useAppViewport";
import { BrandLogo } from "./components/BrandLogo";
import { lazy, Suspense, useState } from "react";
import styled from "styled-components";
import { Button } from "antd";
import { UserAddOutlined } from "@ant-design/icons";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useParams,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./context/AuthContext.js";
import { AuthView } from "./components/AuthView.js";
import { SidebarView } from "./components/SidebarView.js";
import { ChatPane } from "./components/ChatPane.js";
import { ProfilePage } from "./pages/ProfilePage.js";

const AppContainer = styled.div`
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--surface);
`;

const SidebarWrapper = styled.div<{ $hideOnMobile: boolean }>`
  width: 350px;
  height: 100%;

  @media (max-width: 768px) {
    width: 100%;
    display: ${(props) => (props.$hideOnMobile ? "none" : "block")};
  }
`;

const MainContentWrapper = styled.div<{ $hideOnMobile: boolean }>`
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;

  @media (max-width: 768px) {
    width: 100%;
    display: ${(props) => (props.$hideOnMobile ? "none" : "flex")};
  }
`;

const EmptyStatePlaceholder = styled.div`
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  gap: 16px;
  background: radial-gradient(ellipse at 50% 32%, var(--accent-soft), transparent 55%), var(--surface-2);
  color: var(--muted);
  font-size: 16px;
  padding: 20px;
  text-align: center;
  h1 { color: var(--text); font-size: clamp(24px, 4vw, 38px); margin: 0; letter-spacing: -0.04em; }
  p { max-width: 35ch; margin: 0 0 4px; line-height: 1.6; }
`;

interface ActiveChatDetails {
  name: string;
  isGroup: boolean;
}

function ChatLayout() {
  useAppViewport();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);

  const locationState = (location.state as ActiveChatDetails) || {};

  const handleSelectChat = (
    id: string | null,
    name: string,
    isGroup = false,
  ) => {
    if (!id) {
      navigate("/chat");
    } else {
      navigate(`/chat/${id}`, { state: { name, isGroup } });
    }
  };

  const chatName = locationState.name || "";
  const isGroupChat = locationState.isGroup ?? false;

  return (
    <AppContainer>
      <SidebarWrapper $hideOnMobile={!!conversationId}>
        <SidebarView
          selectedChatId={conversationId || ""}
          onSelectChat={handleSelectChat}
          onResolveChat={
            !locationState.name && conversationId
              ? (name, isGroup) =>
                  navigate(location.pathname, {
                    replace: true,
                    state: { name, isGroup },
                  })
              : undefined
          }
          onOpenProfile={() => navigate("/profile")}
          isSearchModalOpen={isSearchModalOpen}
          onSearchModalChange={setIsSearchModalOpen}
        />
      </SidebarWrapper>

      <MainContentWrapper $hideOnMobile={!conversationId}>
        {conversationId ? (
          <ChatPane
            key={conversationId}
            conversationId={conversationId}
            conversationName={chatName}
            isGroup={isGroupChat}
            onBack={() => navigate("/chat")}
          />
        ) : (
          <EmptyStatePlaceholder>
            <BrandLogo wordmark={false} size={62} />
            <h1>Welcome to AetherChat</h1>
            <p>Pick a chat from the sidebar or find someone to talk to.</p>
            <Button type="primary" size="large" icon={<UserAddOutlined />} onClick={() => setIsSearchModalOpen(true)}>
              Start a conversation
            </Button>
          </EmptyStatePlaceholder>
        )}
      </MainContentWrapper>
    </AppContainer>
  );
}

function ProfileRoute() {
  useAppViewport();
  const { user, updateUser, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) return <div className="app-loading" role="status">Loading profile…</div>;
  if (!user) return <Navigate to="/chat" replace />;
  return (
    <ProfilePage
      currentUser={user}
      onBack={() => navigate("/chat")}
      onProfileUpdated={updateUser}
    />
  );
}

const LandingPage = lazy(() => import("./pages/LandingPage"));

function App() {
  const { token } = useAuth();

  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="app-loading" role="status"><BrandLogo />Loading AetherChat...</div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/login"
            element={token ? <Navigate to="/chat" replace /> : <AuthView />}
          />
          <Route
            path="/register"
            element={
              token ? (
                <Navigate to="/chat" replace />
              ) : (
                <AuthView key="register" initialMode="register" />
              )
            }
          />
          <Route path="/chat" element={token ? <ChatLayout /> : <AuthView />} />
          <Route path="/chat/:conversationId" element={token ? <ChatLayout /> : <AuthView />} />
          <Route
            path="/profile"
            element={token ? <ProfileRoute /> : <AuthView />}
          />
          <Route
            path="*"
            element={<Navigate to={token ? "/chat" : "/"} replace />}
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
