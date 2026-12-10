import { useAppViewport } from "./hooks/useAppViewport";
import { BrandLogo } from "./components/BrandLogo";
import { lazy, Suspense } from "react";
import styled from "styled-components";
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
  background: var(--surface-2);
  color: var(--muted);
  font-size: 16px;
  padding: 20px;
  text-align: center;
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
            Select a dialogue or group channel from the menu list to start
            streaming.
          </EmptyStatePlaceholder>
        )}
      </MainContentWrapper>
    </AppContainer>
  );
}

function ProfileRoute() {
  useAppViewport();
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  return (
    <ProfilePage
      currentUser={{
        id: user?.id || "",
        username: typeof user?.username === "string" ? user.username : "",
        email: user?.email || "",
        avatarUrl: user?.avatarUrl || "",
        bio: user?.bio || "",
        githubUrl: user?.githubUrl || "",
        linkedinUrl: user?.linkedinUrl || "",
        websiteUrl: user?.websiteUrl || "",
      }}
      onBack={() => navigate("/chat")}
      onProfileUpdated={(updatedData) => {
        if (updateUser) updateUser(updatedData);
      }}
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
