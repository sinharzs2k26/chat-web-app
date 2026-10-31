'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { Conversation, User } from '@/types';
import { Sidebar } from '@/components/chat/Sidebar';
import { ChatArea } from '@/components/chat/ChatArea';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { SettingsModal } from '@/components/profile/SettingsModal';
import { CreateGroupModal } from '@/components/chat/CreateGroupModal';
import { MessageSquare, Sparkles, Zap } from 'lucide-react';
import { API_URL } from '@/lib/config';
import { registerPushServiceWorker, showInAppNotification } from '@/lib/pushNotifications';

export const MainLayout: React.FC = () => {
  const { user, token } = useAuth();
  const { socket } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const currentUserId = user?._id || user?.id || '';

  // Fetch initial conversations
  useEffect(() => {
    if (!token) return;

    // Register Web Push Service Worker for background notifications
    registerPushServiceWorker(token).catch((err) =>
      console.log('Background push registration:', err)
    );

    fetch(`${API_URL}/api/conversations`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.conversations) {
          setConversations(data.conversations);
        }
      })
      .catch((err) => console.error('Failed to load conversations:', err))
      .finally(() => setLoading(false));
  }, [token]);

  // Real-time conversation list updates
  useEffect(() => {
    if (!socket) return;

    const handleConvUpdated = (data: {
      conversationId: string;
      lastMessage: any;
      unreadCount: number;
      updatedAt: string;
    }) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c._id === data.conversationId);
        if (idx === -1) {
          fetch(`${API_URL}/api/conversations`, {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((res) => res.json())
            .then((d) => {
              if (d.conversations) setConversations(d.conversations);
            });
          return prev;
        }

        const updated = [...prev];
        const conv = { ...updated[idx] };
        conv.lastMessage = data.lastMessage;
        conv.updatedAt = data.updatedAt;

        if (!conv.unreadCounts) conv.unreadCounts = {};
        if (currentUserId) {
          // If conversation is currently open, keep unread at 0
          if (activeConversation && activeConversation._id === data.conversationId) {
            conv.unreadCounts[currentUserId] = 0;
          } else {
            conv.unreadCounts[currentUserId] = data.unreadCount;

            // Trigger foreground notification if document is hidden and conversation not muted
            const isMuted = (conv.mutedBy || []).includes(currentUserId);
            if (document.hidden && !isMuted) {
              const notifTitle = conv.isGroup ? conv.name || 'Group Chat' : data.lastMessage?.senderId?.displayName || 'New Message';
              showInAppNotification(notifTitle, {
                body: data.lastMessage?.content || 'New message received',
                icon: '/favicon.ico',
              });
            }
          }
        }

        updated.splice(idx, 1);
        updated.unshift(conv);
        return updated;
      });
    };

    socket.on('conversation:updated', handleConvUpdated);
    return () => {
      socket.off('conversation:updated', handleConvUpdated);
    };
  }, [socket, token, currentUserId, activeConversation]);

  // Select conversation & clear unread dot locally immediately
  const handleSelectConversation = (conv: Conversation) => {
    setActiveConversation(conv);

    // Immediately clear unread counter in local conversation list
    setConversations((prev) =>
      prev.map((c) => {
        if (c._id === conv._id) {
          const counts = { ...(c.unreadCounts || {}) };
          if (currentUserId) counts[currentUserId] = 0;
          return { ...c, unreadCounts: counts };
        }
        return c;
      })
    );

    // Emit socket message seen
    if (socket) {
      socket.emit('message:seen', { conversationId: conv._id });
    }
  };

  const handleStartNewChat = async (targetUser: User) => {
    try {
      const res = await fetch(`${API_URL}/api/conversations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ participantId: targetUser._id || targetUser.id }),
      });

      const data = await res.json();
      if (res.ok && data.conversation) {
        setConversations((prev) => {
          const exists = prev.find((c) => c._id === data.conversation._id);
          if (exists) return prev;
          return [data.conversation, ...prev];
        });
        handleSelectConversation(data.conversation);
      }
    } catch (err) {
      console.error('Failed to start chat:', err);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/conversations/${convId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c._id !== convId));
        if (activeConversation?._id === convId) {
          setActiveConversation(null);
        }
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
  };

  const handleUpdateConversation = (updated: Conversation) => {
    setActiveConversation(updated);
    setConversations((prev) =>
      prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
    );
  };

  const handleLeaveGroup = (convId: string) => {
    setConversations((prev) => prev.filter((c) => c._id !== convId));
    if (activeConversation?._id === convId) {
      setActiveConversation(null);
    }
  };

  return (
    <div className="flex h-screen h-[100dvh] w-screen overflow-hidden bg-background">
      {/* Sidebar Panel */}
      <div
        className={`w-full md:w-80 lg:w-[390px] flex-shrink-0 h-full transition-all duration-200 ${
          activeConversation ? 'hidden md:flex' : 'flex'
        }`}
      >
        <Sidebar
          conversations={conversations}
          activeConversation={activeConversation}
          onSelectConversation={handleSelectConversation}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenCreateGroup={() => setIsCreateGroupOpen(true)}
          onStartNewChat={handleStartNewChat}
          onDeleteConversation={handleDeleteConversation}
          isLoading={loading}
        />
      </div>

      {/* Main Chat Area / Empty State */}
      <div
        className={`flex-1 h-full min-w-0 transition-all duration-200 ${
          !activeConversation ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeConversation ? (
          <ChatArea
            conversation={activeConversation}
            onBackMobile={() => setActiveConversation(null)}
            onDeleteConversation={handleDeleteConversation}
            onUpdateConversation={handleUpdateConversation}
            onLeaveGroup={handleLeaveGroup}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-background chat-pattern select-none">
            <div className="max-w-md w-full p-8 rounded-3xl bg-card/80 border border-border/80 shadow-sm backdrop-blur-md flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-primary to-sky-400 text-white flex items-center justify-center mb-4 shadow-lg shadow-primary/20">
                <MessageSquare className="w-8 h-8" />
              </div>

              <h2 className="text-xl font-bold text-foreground mb-1 tracking-tight">
                Welcome to Web Chat
              </h2>
              <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
                Select a conversation from the left sidebar or search users to start chatting instantly.
              </p>

              <div className="grid grid-cols-2 gap-3 w-full text-left text-xs">
                <div className="p-3 rounded-2xl bg-muted/50 border border-border/50 flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Zap className="w-3.5 h-3.5 text-primary" />
                    <span>Real-Time</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">Instant messages, live typing, seen status.</span>
                </div>

                <div className="p-3 rounded-2xl bg-muted/50 border border-border/50 flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Rich Media</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">Photos, voice notes, videos, documents.</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />

      {/* Dedicated Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Create Group Modal */}
      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        onGroupCreated={(newGroup) => {
          setConversations((prev) => [newGroup, ...prev]);
          handleSelectConversation(newGroup);
        }}
      />
    </div>
  );
};
