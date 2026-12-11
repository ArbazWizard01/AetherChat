import { BrandLogo } from "./BrandLogo";
import { BotAvatar } from "./BotAvatar";
import { API_BASE_URL } from "../config/api";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { Badge, Typography, Button, Avatar, Spin, Modal, message } from "antd";
import {
  MessageOutlined,
  TeamOutlined,
  LogoutOutlined,
  SettingOutlined,
  PlusOutlined,
  DeleteOutlined,
  UserAddOutlined,
  BellOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useSocket } from "../context/SocketContext";
import { useAuth } from "../context/AuthContext";
import { formatTime12Hour, formatSmartDate } from "../utils/dateFormatter";

import { SearchUserModal } from "./SearchUserModal";
import { PendingRequests } from "./PendingRequests";
import { CreateGroupModal } from "./CreateGroupModal";

import {
  SidebarContainer,
  BrandHeader,
  BrandTitle,
  UserHeader,
  ProfileWrapper,
  UserMeta,
  HeaderActions,
  TabButtonGroup,
  TabButton,
  GroupActionWrapper,
  ListWrapper,
  StyledListItem,
  StyledGroupAvatar,
  ItemContentWrapper,
  ChatTitleRow,
  ChatSubtitleRow,
  TimeText,
  SubtitleText,
  StateContainer,
  UnreadBadge,
  DeleteChatBtn,
  HeaderBadge,
} from "./SidebarView.styles";

const { Text } = Typography;
type ChatTab = "messages" | "groups";

interface SidebarViewProps {
  selectedChatId: string | null;
  onSelectChat: (id: string | null, name: string, isGroup?: boolean) => void;
  onResolveChat?: (name: string, isGroup: boolean) => void;
  onOpenProfile: () => void;
  isSearchModalOpen: boolean;
  onSearchModalChange: (open: boolean) => void;
}

const getChatTitle = (item: any, currentUserId?: string): string => {
  if (item.name && item.name.trim() !== "") {
    return item.name;
  }

  const peer =
    item.peer || item.otherUser || item.recipient || item.user || item.receiver;
  if (peer) {
    if (peer.username) return peer.username;
    if (peer.name) return peer.name;
    if (peer.displayName) return peer.displayName;
    if (peer.email) return peer.email.split("@")[0];
  }

  const participants = item.participants || item.members || item.users;
  if (Array.isArray(participants) && participants.length > 0) {
    const otherMember =
      participants.find(
        (p: any) => (p.id || p._id || p.userId) !== currentUserId,
      ) || participants[0];

    if (otherMember) {
      return (
        otherMember.username ||
        otherMember.name ||
        otherMember.displayName ||
        otherMember.email?.split("@")[0] ||
        "Chat Partner"
      );
    }
  }

  return "Direct Message";
};

const getChatAvatar = (
  item: any,
  currentUserId?: string,
): string | undefined => {
  if (item.avatarUrl) return item.avatarUrl;

  const peer = item.peer || item.otherUser || item.recipient || item.user;
  if (peer?.avatarUrl) return peer.avatarUrl;

  const participants = item.participants || item.members;
  if (Array.isArray(participants)) {
    const otherMember = participants.find(
      (p: any) => (p.id || p._id || p.userId) !== currentUserId,
    );
    if (otherMember?.avatarUrl) return otherMember.avatarUrl;
  }

  return undefined;
};

export const SidebarView: React.FC<SidebarViewProps> = ({
  selectedChatId,
  onSelectChat,
  onResolveChat,
  onOpenProfile,
  isSearchModalOpen,
  onSearchModalChange,
}) => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<ChatTab>("messages");
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isPendingModalOpen, setIsPendingModalOpen] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);

  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState<boolean>(false);

  const listRequest = useRef(0);
  const fetchConversations = useCallback(async () => {
    const request = ++listRequest.current;
    try {
      const response = await axios.get(
        `${API_BASE_URL}/conversations`,
        { withCredentials: true },
      );
      const data: any[] = response.data || [];

      if (request === listRequest.current) {
        setConversations(Array.from(new Map(data.map(item => [item.id, item])).values()));
      }
    } catch (err) {
      console.error("Failed to sync conversations from database.", err);
    }
  }, []);

  const { socket } = useSocket();

  const fetchPendingCount = useCallback(async () => {
    try {
      const response = await axios.get(
        `${API_BASE_URL}/contacts/pending`,
        { withCredentials: true },
      );
      const incoming = response.data?.incoming || [];
      setPendingCount(incoming.length);
    } catch (err) {
      console.error("Failed to fetch pending requests count.", err);
    }
  }, []);

  useEffect(() => {
    const refresh = (event: MessageEvent) => {
      const { type } = JSON.parse(event.data);
      if (typeof type !== "string") return;
      if (type.startsWith("FRIEND_REQUEST_")) void fetchPendingCount();
      if (["NEW_MESSAGE", "ONLINE_USERS", "MESSAGES_READ", "MESSAGES_DELIVERED", "CONVERSATIONS_CHANGED",
        "MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_UPDATED"].includes(type)) void fetchConversations();
    };
    socket?.addEventListener("message", refresh);
    return () => socket?.removeEventListener("message", refresh);
  }, [socket, fetchConversations, fetchPendingCount]);

  useEffect(() => {
    let active = true;
    void fetchConversations().finally(() => { if (active) setLoading(false); });
    void fetchPendingCount();
    return () => { active = false; };
  }, [fetchConversations, fetchPendingCount, socket]);

  useEffect(() => {
    const selected = conversations.find(c => c.id === selectedChatId);
    if (selected) onResolveChat?.(getChatTitle(selected, user?.id), selected.isGroup);
  }, [conversations, selectedChatId, onResolveChat, user?.id]);

  const handleSelectChat = async (
    id: string,
    name: string,
    isGroup: boolean = false,
  ) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
    );

    onSelectChat(id, name, isGroup);
    if (socket?.readyState === WebSocket.OPEN) return;

    try {
      await axios.patch(
        `${API_BASE_URL}/conversations/${id}/read`,
        {},
        { withCredentials: true },
      );
    } catch (err) {
      console.error("Failed to mark messages as read", err);
    }
  };

  const handleDeleteConversation = (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    Modal.confirm({
      title: "Delete Chat",
      content: "Are you sure you want to delete this chat thread?",
      okText: "Delete",
      okType: "danger",
      onOk: async () => {
        try {
          await axios.delete(
            `${API_BASE_URL}/conversations/${chatId}`,
            { withCredentials: true },
          );
          message.success("Chat deleted successfully");

          setConversations((prev) => prev.filter((c) => c.id !== chatId));
          if (selectedChatId === chatId) {
            onSelectChat(null, "");
          }
        } catch {
          message.error("Could not delete this chat");
        }
      },
    });
  };

  const displayConversations = conversations.map(item => item.id === selectedChatId ? { ...item, unreadCount: 0 } : item);
  const directMessages = displayConversations.filter(c => !c.isGroup);
  const groupChats = displayConversations.filter(c => c.isGroup);

  const totalUnreadMessages = directMessages.reduce(
    (sum, item) => sum + (item.unreadCount || 0),
    0,
  );
  const totalUnreadGroups = groupChats.reduce(
    (sum, item) => sum + (item.unreadCount || 0),
    0,
  );

  const renderRowTimestamp = (timeString?: string) => {
    if (!timeString) return "";
    const smartLabel = formatSmartDate(timeString);
    return smartLabel === "Today" ? formatTime12Hour(timeString) : smartLabel;
  };

  const usernameStr = typeof user?.username === "string" ? user.username : "";
  const avatarLetter = usernameStr ? usernameStr.charAt(0).toUpperCase() : "U";

  return (
    <SidebarContainer>
      <BrandHeader>
        <BrandTitle>
          <BrandLogo />
        </BrandTitle>
      </BrandHeader>

      <UserHeader>
        <ProfileWrapper onClick={onOpenProfile} title="View Profile">
          <Avatar src={user?.avatarUrl} style={{ backgroundColor: "#1890ff" }}>
            {!user?.avatarUrl && avatarLetter}
          </Avatar>
          <UserMeta>
            <Text strong>{usernameStr || "Aether User"}</Text>
          </UserMeta>
        </ProfileWrapper>

        <HeaderActions>
          <Button
            type="text"
            icon={<UserAddOutlined style={{ fontSize: "16px" }} />}
            onClick={() => onSearchModalChange(true)}
            title="Search & Add Users"
          />

          <HeaderBadge count={pendingCount} size="small" offset={[-2, 4]}>
            <Button
              type="text"
              icon={<BellOutlined style={{ fontSize: "16px" }} />}
              onClick={() => setIsPendingModalOpen(true)}
              title="Pending Invitations"
            />
          </HeaderBadge>

          <Button
            type="text"
            icon={<SettingOutlined />}
            onClick={onOpenProfile}
            title="Profile Settings"
          />

          <Button
            type="text"
            icon={<LogoutOutlined />}
            onClick={logout}
            danger
            title="Logout"
          />
        </HeaderActions>
      </UserHeader>

      <TabButtonGroup>
        <TabButton
          type={activeTab === "messages" ? "primary" : "default"}
          icon={<MessageOutlined />}
          $active={activeTab === "messages"}
          onClick={() => setActiveTab("messages")}
        >
          Messages
          {totalUnreadMessages > 0 && (
            <Badge
              count={totalUnreadMessages}
              style={{
                marginLeft: 8,
                backgroundColor: activeTab === "messages" ? "#fff" : "#ff4d4f",
                color: activeTab === "messages" ? "#1890ff" : "#fff",
              }}
            />
          )}
        </TabButton>
        <TabButton
          type={activeTab === "groups" ? "primary" : "default"}
          icon={<TeamOutlined />}
          $active={activeTab === "groups"}
          onClick={() => setActiveTab("groups")}
        >
          Groups
          {totalUnreadGroups > 0 && (
            <Badge
              count={totalUnreadGroups}
              style={{
                marginLeft: 8,
                backgroundColor: activeTab === "groups" ? "#fff" : "#ff4d4f",
                color: activeTab === "groups" ? "#1890ff" : "#fff",
              }}
            />
          )}
        </TabButton>
      </TabButtonGroup>

      {activeTab === "groups" && (
        <GroupActionWrapper>
          <Button
            type="dashed"
            block
            icon={<PlusOutlined />}
            onClick={() => setIsCreateGroupOpen(true)}
          >
            Create New Group
          </Button>
        </GroupActionWrapper>
      )}

      <ListWrapper>
        {loading ? (
          <StateContainer role="status">
            <Spin /> Loading conversations…
          </StateContainer>
        ) : activeTab === "messages" ? (
          directMessages.length === 0 ? (
            <StateContainer>
              <span>No conversations yet.</span>
              <Button icon={<UserAddOutlined />} onClick={() => onSearchModalChange(true)}>Add a contact</Button>
            </StateContainer>
          ) : (
            directMessages.map((item) => {
              const chatTitle = getChatTitle(item, user?.id);
              const peerAvatar = getChatAvatar(item, user?.id);
              const itemInitial =
                chatTitle.length > 0 ? chatTitle.charAt(0).toUpperCase() : "C";

              return (
                <StyledListItem
                  key={item.id}
                  $active={item.id === selectedChatId}
                  onClick={() => handleSelectChat(item.id, chatTitle, false)}
                >
                  <Badge
                    dot={chatTitle !== "AetherBot"}
                    status={item.isOnline ? "success" : "default"}
                    offset={[-2, 32]}
                  >
                    {chatTitle === "AetherBot" ? <BotAvatar /> : <Avatar
                      src={peerAvatar}
                      style={{ backgroundColor: "#1890ff" }}
                    >
                      {!peerAvatar && itemInitial}
                    </Avatar>}
                  </Badge>

                  <ItemContentWrapper>
                    <ChatTitleRow>
                      <Text strong style={{ maxWidth: "130px" }}>
                        {chatTitle}{chatTitle === "AetherBot" && <small style={{ display: "block", color: "var(--muted)", fontWeight: 400 }}>AI Assistant</small>}
                      </Text>
                      <TimeText>
                        {renderRowTimestamp(item.lastMessageTime)}
                      </TimeText>
                    </ChatTitleRow>
                    <ChatSubtitleRow>
                      <SubtitleText style={{ maxWidth: "140px" }}>
                        {item.lastMessageText || "Click to open chat..."}
                      </SubtitleText>
                      {item.unreadCount > 0 && (
                        <UnreadBadge count={item.unreadCount} size="small" />
                      )}
                    </ChatSubtitleRow>
                  </ItemContentWrapper>

                  <DeleteChatBtn
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={(e) => handleDeleteConversation(e, item.id)}
                  />
                </StyledListItem>
              );
            })
          )
        ) : groupChats.length === 0 ? (
          <StateContainer>No group chats found</StateContainer>
        ) : (
          groupChats.map((item) => {
            const chatTitle = getChatTitle(item, user?.id);
            const groupAvatar = getChatAvatar(item, user?.id);

            return (
              <StyledListItem
                key={item.id}
                $active={item.id === selectedChatId}
                onClick={() => handleSelectChat(item.id, chatTitle, true)}
              >
                <StyledGroupAvatar
                  src={groupAvatar}
                  icon={!groupAvatar && <TeamOutlined />}
                >
                  {!groupAvatar && chatTitle.charAt(0).toUpperCase()}
                </StyledGroupAvatar>

                <ItemContentWrapper>
                  <ChatTitleRow>
                    <Text strong style={{ maxWidth: "130px" }}>
                      {chatTitle}
                    </Text>
                    <TimeText>
                      {renderRowTimestamp(item.lastMessageTime)}
                    </TimeText>
                  </ChatTitleRow>
                  <ChatSubtitleRow>
                    <SubtitleText style={{ maxWidth: "140px" }}>
                      {item.lastMessageText || "Community chat..."}
                    </SubtitleText>
                    {item.unreadCount > 0 && (
                      <UnreadBadge count={item.unreadCount} size="small" />
                    )}
                  </ChatSubtitleRow>
                </ItemContentWrapper>

                <DeleteChatBtn
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={(e) => handleDeleteConversation(e, item.id)}
                />
              </StyledListItem>
            );
          })
        )}
      </ListWrapper>

      <SearchUserModal
        isOpen={isSearchModalOpen}
        onClose={() => onSearchModalChange(false)}
        onContactAdded={() => {
          setActiveTab("messages");
          void fetchConversations();
        }}
      />

      <Modal
        title={null}
        footer={null}
        open={isPendingModalOpen}
        onCancel={() => setIsPendingModalOpen(false)}
        width={480}
        destroyOnHidden
        centered
      >
        <PendingRequests
          onContactAccepted={() => {
            fetchConversations();
            fetchPendingCount();
          }}
        />
      </Modal>

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        onGroupCreated={(newGroup) => {
          fetchConversations();
          if (newGroup?.id) {
            handleSelectChat(newGroup.id, newGroup.name || "New Group", true);
          }
        }}
      />
    </SidebarContainer>
  );
};
