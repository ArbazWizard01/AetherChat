import { BotAvatar } from "./BotAvatar";
import { API_BASE_URL } from "../config/api";
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { message } from "antd";
import {
  Search,
  X,
  UserPlus,
  Check,
  Loader2,
  User as UserIcon,
} from "lucide-react";

import {
  ModalOverlay,
  ModalContainer,
  ModalHeader,
  ModalTitle,
  CloseButton,
  SearchSection,
  SearchInputWrapper,
  SearchInput,
  ClearSearchButton,
  ResultsSection,
  UserList,
  UserCard,
  UserInfo,
  AvatarWrapper,
  AvatarImage,
  AvatarFallback,
  UserDetails,
  Username,
  UserEmail,
  ActionButton,
  EmptyState,
  StatusBadge,
} from "./SearchUserModal.styles.js";

export interface SearchedUser {
  id: string;
  username: string;
  email: string;
  avatarUrl?: string;
  relationshipStatus?: "none" | "pending_sent" | "pending_received" | "friends";
}

interface SearchUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContactAdded: () => void;
}

export const SearchUserModal: React.FC<SearchUserModalProps> = ({
  isOpen,
  onClose,
  onContactAdded,
}) => {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<SearchedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingIds, setSendingIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [searchVersion, setSearchVersion] = useState(0);
  useEffect(() => {
    if (!isOpen || !query.trim()) {
      setUsers([]);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const timer = setTimeout(async () => {
      try {
        const response = await axios.get<{ users: SearchedUser[] }>(
          `${API_BASE_URL}/contacts/search`,
          { params: { query: query.trim() }, signal: controller.signal },
        );
        if (!controller.signal.aborted) setUsers(response.data.users);
      } catch {
        if (!controller.signal.aborted) setError("Failed to search users.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, query, searchVersion]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setUsers([]);
      setError(null);
    }
  }, [isOpen]);

  const handleSendInvite = async (targetUserId: string) => {
    setSendingIds((prev) => ({ ...prev, [targetUserId]: true }));

    try {
      const { data } = await axios.post<{ conversationId?: string }>(
        `${API_BASE_URL}/contacts/requests/send`,
        { receiverId: targetUserId },
        { withCredentials: true },
      );

      setSearchVersion(version => version + 1);
      if (data.conversationId) {
        onContactAdded();
        onClose();
        message.success({ key: `contact-${targetUserId}`, content: "AetherBot is ready to chat." });
      } else {
        message.success({ key: `contact-${targetUserId}`, content: "Contact request sent." });
      }
    } catch (err) {
      message.error({ key: `contact-${targetUserId}`, content:
        (axios.isAxiosError(err) && err.response?.data?.error) || "Failed to send contact request." });
    } finally {
      setSendingIds((prev) => ({ ...prev, [targetUserId]: false }));
    }
  };

  if (!isOpen) return null;

  return (
    <ModalOverlay onClick={onClose}>
      <ModalContainer onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Add New Contact</ModalTitle>
          <CloseButton type="button" aria-label="Close contact search" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <SearchSection>
          <SearchInputWrapper>
            <Search size={18} />
            <SearchInput
              type="text"
              ref={searchInput}
              aria-label="Search by username or email"
              placeholder="Search by username or email address..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            {query && (
              <ClearSearchButton type="button" aria-label="Clear search" onClick={() => {
                setQuery("");
                searchInput.current?.focus();
              }}>
                <X size={16} />
              </ClearSearchButton>
            )}
          </SearchInputWrapper>
        </SearchSection>

        <ResultsSection>
          {loading ? (
            <EmptyState>
              <Loader2 size={24} className="spinner" />
              <span>Searching directory...</span>
            </EmptyState>
          ) : error ? (
            <EmptyState style={{ color: "#ff4d4f" }}>{error}</EmptyState>
          ) : users.length > 0 ? (
            <UserList>
              {users.map((user) => {
                const isRequestSent = user.relationshipStatus === "pending_sent";
                const isAlreadyFriend = user.relationshipStatus === "friends";
                const isPendingReceived =
                  user.relationshipStatus === "pending_received";
                const isSending = sendingIds[user.id];

                return (
                  <UserCard key={user.id}>
                    <UserInfo>
                      <AvatarWrapper>
                        {user.username === "AetherBot" ? <BotAvatar size={40} /> : user.avatarUrl ? (
                          <AvatarImage
                            src={user.avatarUrl}
                            alt={user.username}
                          />
                        ) : (
                          <AvatarFallback>
                            {user.username
                              ? user.username.charAt(0).toUpperCase()
                              : "U"}
                          </AvatarFallback>
                        )}
                      </AvatarWrapper>

                      <UserDetails>
                        <Username>{user.username}</Username>
                        <UserEmail>{user.email}</UserEmail>
                      </UserDetails>
                    </UserInfo>

                    {isAlreadyFriend ? (
                      <StatusBadge $type="friend">Connected</StatusBadge>
                    ) : isPendingReceived ? (
                      <StatusBadge $type="pending">
                        Request Received
                      </StatusBadge>
                    ) : isRequestSent ? (
                      <StatusBadge $type="sent">
                        <Check size={14} /> Invite Sent
                      </StatusBadge>
                    ) : (
                      <ActionButton
                        onClick={() => handleSendInvite(user.id)}
                        disabled={isSending}
                      >
                        {isSending ? (
                          <Loader2 size={16} className="spinner" />
                        ) : (
                          <>
                            <UserPlus size={16} />
                            <span>Add</span>
                          </>
                        )}
                      </ActionButton>
                    )}
                  </UserCard>
                );
              })}
            </UserList>
          ) : query.trim() ? (
            <EmptyState>
              <UserIcon size={32} />
              <span>No users found matching "{query}"</span>
            </EmptyState>
          ) : (
            <EmptyState>
              <Search size={32} />
              <span>Type a username or email to search</span>
            </EmptyState>
          )}
        </ResultsSection>
      </ModalContainer>
    </ModalOverlay>
  );
};
