'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Conversation, Message, User } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { MessageBubble } from './MessageBubble';
import { uploadMediaFile } from '@/lib/supabase';
import { sounds } from '@/lib/sounds';
import {
  Send,
  Paperclip,
  ArrowLeft,
  Loader2,
  Smile,
  ShieldCheck,
  ChevronDown,
  Ban,
  ShieldAlert,
  Trash2,
  AlertTriangle,
  Users,
  Settings,
  Bell,
  BellOff,
  X,
  CornerUpLeft,
} from 'lucide-react';
import { GroupSettingsModal } from './GroupSettingsModal';
import { MediaViewerModal } from './MediaViewerModal';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';
import { API_URL } from '@/lib/config';

interface ChatAreaProps {
  conversation: Conversation;
  onBackMobile: () => void;
  onDeleteConversation: (convId: string) => void;
  onUpdateConversation?: (updated: Conversation) => void;
  onLeaveGroup?: (convId: string) => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  conversation,
  onBackMobile,
  onDeleteConversation,
  onUpdateConversation,
  onLeaveGroup,
}) => {
  const { user, token, updateUser } = useAuth();
  const { socket, onlineUsers } = useSocket();

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map());
  const [isUploading, setIsUploading] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);
  const [showDeleteConvConfirm, setShowDeleteConvConfirm] = useState(false);
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [mediaModalSrc, setMediaModalSrc] = useState<{ url: string; fileName?: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<any>(null);
  const highlightTimeoutRef = useRef<any>(null);

  const currentUserId = user?._id || user?.id || '';
  const otherParticipant = conversation.participants.find(
    (p) => (p._id || p.id) !== currentUserId
  );
  const otherId = otherParticipant?._id || otherParticipant?.id || '';
  const isUserBlockedByMe = user?.blockedUsers?.some((id) => (typeof id === 'object' ? (id as any)._id || (id as any).id : id) === otherId) || false;
  const isOnline = !isUserBlockedByMe && otherParticipant ? (otherParticipant.isOnline || onlineUsers.has(otherId)) : false;

  const [isTogglingMute, setIsTogglingMute] = useState(false);
  const myUserId = user?._id || user?.id || '';
  const isConversationMuted = (conversation.mutedBy || []).some(
    (id) => (typeof id === 'object' ? (id as any)._id || (id as any).id : id) === myUserId
  );

  const handleToggleMute = async () => {
    if (isTogglingMute) return;
    setIsTogglingMute(true);
    try {
      const res = await fetch(`${API_URL}/api/conversations/${conversation._id}/mute`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.conversation) {
        if (onUpdateConversation) {
          onUpdateConversation(data.conversation);
        }
      }
    } catch (err) {
      console.error('Failed to toggle mute:', err);
    } finally {
      setIsTogglingMute(false);
    }
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    setShowScrollBottom(scrollHeight - scrollTop - clientHeight > 180);
  };

  // Fetch message history
  useEffect(() => {
    if (!conversation._id || !token) return;

    setLoading(true);
    fetch(`${API_URL}/api/messages/${conversation._id}?limit=60`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.messages) {
          setMessages(data.messages);
          setTimeout(() => scrollToBottom('auto'), 80);
        }
      })
      .catch((err) => console.error('Failed to load messages:', err))
      .finally(() => setLoading(false));

    if (socket) {
      socket.emit('conversation:join', conversation._id);
      socket.emit('message:seen', { conversationId: conversation._id });
    }

    return () => {
      if (socket) {
        socket.emit('conversation:leave', conversation._id);
      }
    };
  }, [conversation._id, token, socket]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (payload: { message: Message; tempId?: string }) => {
      if (payload.message.conversationId === conversation._id) {
        const isFromMe =
          (typeof payload.message.senderId === 'object'
            ? payload.message.senderId._id || payload.message.senderId.id
            : payload.message.senderId) === currentUserId;

        if (!isFromMe) {
          if (!isConversationMuted) {
            sounds.playReceived();
          }
        }

        setMessages((prev) => {
          // Check by tempId first (optimistic message confirmed by server)
          if (payload.tempId) {
            const tempIdx = prev.findIndex((m) => m.tempId === payload.tempId || m._id === payload.tempId);
            if (tempIdx !== -1) {
              const copy = [...prev];
              // Keep animate: false so already rendered bubble doesn't re-trigger animation
              copy[tempIdx] = {
                ...payload.message,
                replyTo: payload.message.replyTo || prev[tempIdx].replyTo,
                animate: false,
              };
              return copy;
            }
          }
          // Avoid duplicate push if already exists
          const exists = prev.some((m) => m._id === payload.message._id);
          if (exists) return prev;

          // New incoming message: flag animate true for single entrance animation
          return [...prev, { ...payload.message, animate: true }];
        });

        setTimeout(() => scrollToBottom('smooth'), 50);
        socket.emit('message:seen', { conversationId: conversation._id });
      }
    };

    const handleMessageError = (data: { conversationId: string; tempId?: string; error: string }) => {
      if (data.conversationId === conversation._id) {
        if (data.tempId) {
          setMessages((prev) => prev.filter((m) => m.tempId !== data.tempId && m._id !== data.tempId));
        }
        setErrorMessage(data.error);
        setTimeout(() => setErrorMessage(''), 4000);
      }
    };

    const handleTypingStatus = (data: {
      conversationId: string;
      userId: string;
      username?: string;
      displayName?: string;
      isTyping: boolean;
    }) => {
      if (data.conversationId === conversation._id && data.userId !== currentUserId) {
        setTypingUsers((prev) => {
          const next = new Map(prev);
          if (data.isTyping) {
            // Find display name from conversation participants if available, fallback to event data
            const participant = conversation.participants.find(
              (p) => (p._id || p.id) === data.userId
            );
            const name = participant?.displayName || data.displayName || data.username || 'Someone';
            next.set(data.userId, name);
          } else {
            next.delete(data.userId);
          }
          return next;
        });
      }
    };

    const handleMessageEdited = (data: { messageId: string; content: string; isEdited: boolean }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === data.messageId
            ? { ...msg, content: data.content, isEdited: true }
            : msg
        )
      );
    };

    const handleMessageDeleted = (data: { messageId: string }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === data.messageId
            ? { ...msg, isDeleted: true, content: 'This message was deleted' }
            : msg
        )
      );
    };

    const handleMessageReacted = (data: { messageId: string; reactions: any[] }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === data.messageId
            ? { ...msg, reactions: data.reactions }
            : msg
        )
      );
    };

    const handleReadReceipt = (data: { conversationId: string; readByUserId: string }) => {
      if (data.conversationId === conversation._id) {
        setMessages((prev) =>
          prev.map((msg) => {
            if (!msg.readBy.includes(data.readByUserId)) {
              return { ...msg, readBy: [...msg.readBy, data.readByUserId] };
            }
            return msg;
          })
        );
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:error', handleMessageError);
    socket.on('typing:status', handleTypingStatus);
    socket.on('message:edited', handleMessageEdited);
    socket.on('message:deleted', handleMessageDeleted);
    socket.on('message:reacted', handleMessageReacted);
    socket.on('message:read_receipt', handleReadReceipt);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:error', handleMessageError);
      socket.off('typing:status', handleTypingStatus);
      socket.off('message:edited', handleMessageEdited);
      socket.off('message:deleted', handleMessageDeleted);
      socket.off('message:reacted', handleMessageReacted);
      socket.off('message:read_receipt', handleReadReceipt);
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    };
  }, [socket, conversation._id, currentUserId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);

    if (!socket) return;
    if (!isTyping) {
      setIsTyping(true);
      socket.emit('typing:start', { conversationId: conversation._id });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      socket.emit('typing:stop', { conversationId: conversation._id });
    }, 1500);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !socket || !user) return;

    if (isUserBlockedByMe) {
      setErrorMessage('You have blocked this user. Unblock to send messages.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    sounds.playSent();
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: Message = {
      _id: tempId,
      tempId,
      conversationId: conversation._id,
      senderId: user,
      content: inputText.trim(),
      mediaType: 'text',
      isEdited: false,
      isDeleted: false,
      replyTo: replyingTo
        ? {
            _id: replyingTo._id,
            content: replyingTo.content,
            mediaType: replyingTo.mediaType,
            fileName: replyingTo.fileName,
            isDeleted: replyingTo.isDeleted,
            senderId: replyingTo.senderId,
          }
        : null,
      readBy: [currentUserId],
      reactions: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      animate: true,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setTimeout(() => scrollToBottom('smooth'), 40);

    socket.emit('message:send', {
      conversationId: conversation._id,
      content: inputText.trim(),
      mediaType: 'text',
      tempId,
      replyToId: replyingTo?._id,
    });

    setInputText('');
    setReplyingTo(null);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    setIsTyping(false);
    socket.emit('typing:stop', { conversationId: conversation._id });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket || !user) return;

    if (isUserBlockedByMe) {
      setErrorMessage('You have blocked this user. Unblock to send files.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    setIsUploading(true);
    try {
      const { publicUrl, fileName, fileSize, error } = await uploadMediaFile(file, 'attachments');
      if (error || !publicUrl) {
        alert(`Upload error: ${error || 'Failed to upload'}`);
        return;
      }

      sounds.playSent();

      let mediaType: 'image' | 'video' | 'audio' | 'file' = 'file';
      if (file.type.startsWith('image/')) mediaType = 'image';
      else if (file.type.startsWith('video/')) mediaType = 'video';
      else if (file.type.startsWith('audio/')) mediaType = 'audio';

      const tempId = `temp-${Date.now()}`;
      const optimisticMessage: Message = {
        _id: tempId,
        tempId,
        conversationId: conversation._id,
        senderId: user,
        content: publicUrl,
        mediaType,
        fileName: fileName || file.name,
        fileSize: fileSize || file.size,
        isEdited: false,
        isDeleted: false,
        replyTo: replyingTo
          ? {
              _id: replyingTo._id,
              content: replyingTo.content,
              mediaType: replyingTo.mediaType,
              fileName: replyingTo.fileName,
              isDeleted: replyingTo.isDeleted,
              senderId: replyingTo.senderId,
            }
          : null,
        readBy: [currentUserId],
        reactions: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        animate: true,
      };

      setMessages((prev) => [...prev, optimisticMessage]);
      setTimeout(() => scrollToBottom('smooth'), 50);

      socket.emit('message:send', {
        conversationId: conversation._id,
        content: publicUrl,
        mediaType,
        fileName: fileName || file.name,
        fileSize: fileSize || file.size,
        tempId,
        replyToId: replyingTo?._id,
      });

      setReplyingTo(null);
    } catch (err) {
      console.error('File upload failed:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleEditMessage = (messageId: string, newContent: string) => {
    if (!socket) return;
    socket.emit('message:edit', { messageId, newContent });
  };

  const handleDeleteMessage = (messageId: string) => {
    if (!socket) return;
    socket.emit('message:delete', { messageId });
  };

  const handleJumpToMessage = (targetMessageId: string) => {
    if (!targetMessageId) return;
    const targetElement = document.getElementById(`msg-${targetMessageId}`);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(targetMessageId);
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1600);
    }
  };

  const handleReactMessage = (messageId: string, emoji: string) => {
    if (!socket) return;
    socket.emit('message:react', { messageId, emoji });
  };

  const handleToggleBlock = async () => {
    if (!otherId || !token) return;
    setBlockLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/users/block/${otherId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        updateUser({ blockedUsers: data.blockedUsers });
      }
    } catch (err) {
      console.error('Failed to toggle block:', err);
    } finally {
      setBlockLoading(false);
      setShowBlockConfirm(false);
    }
  };

  const renderMessagesWithDateSeparators = () => {
    let lastDate = '';

    return messages.map((msg) => {
      const msgDate = new Date(msg.createdAt);
      let dateHeader = '';

      if (isToday(msgDate)) dateHeader = 'Today';
      else if (isYesterday(msgDate)) dateHeader = 'Yesterday';
      else dateHeader = format(msgDate, 'MMMM d, yyyy');

      const showSeparator = dateHeader !== lastDate;
      lastDate = dateHeader;

      const senderObjId =
        typeof msg.senderId === 'object'
          ? msg.senderId._id || msg.senderId.id
          : msg.senderId;
      const isMe = senderObjId === currentUserId;

      return (
        <React.Fragment key={msg._id || msg.tempId}>
          {showSeparator && (
            <div className="flex items-center justify-center my-3 select-none">
              <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-card/80 text-muted-foreground border border-border/60 shadow-2xs backdrop-blur-xs">
                {dateHeader}
              </span>
            </div>
          )}
          <MessageBubble
            message={msg}
            isMe={isMe}
            isGroup={!!conversation.isGroup}
            isHighlighted={highlightedMessageId === msg._id}
            currentUserId={currentUserId}
            onEdit={handleEditMessage}
            onDelete={handleDeleteMessage}
            onReact={handleReactMessage}
            onReply={(replyMsg) => {
              setReplyingTo(replyMsg);
              setTimeout(() => textInputRef.current?.focus(), 50);
            }}
            onJumpToMessage={handleJumpToMessage}
            onOpenMediaModal={(url, fileName) => {
              setMediaModalSrc({ url, fileName });
            }}
          />
        </React.Fragment>
      );
    });
  };

  return (
    <div className="flex flex-col h-full bg-background relative overflow-hidden select-none w-full safe-bottom">
      {/* Top Chat Header */}
      <div className="px-4 py-3 border-b border-border bg-card/70 backdrop-blur-md flex items-center justify-between z-10 shadow-2xs safe-top">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBackMobile}
            className="md:hidden p-2 -ml-1 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-tr from-primary/30 to-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary shadow-xs">
              {conversation.isGroup ? (
                conversation.groupAvatar ? (
                  <img
                    src={conversation.groupAvatar}
                    alt={conversation.name || 'Group'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Users className="w-5 h-5 text-primary" />
                )
              ) : otherParticipant?.avatarUrl ? (
                <img
                  src={otherParticipant.avatarUrl}
                  alt={otherParticipant.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                otherParticipant?.displayName?.charAt(0).toUpperCase() || '?'
              )}
            </div>
            {!conversation.isGroup && isOnline && (
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full ring-2 ring-card" />
            )}
          </div>

          <div className="min-w-0 truncate">
            <h3 className="font-semibold text-sm leading-tight text-foreground truncate">
              {conversation.isGroup ? conversation.name || 'Group Chat' : otherParticipant?.displayName || 'User'}
            </h3>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              {typingUsers.size > 0 ? (
                <span className="text-primary font-medium animate-pulse">
                  {conversation.isGroup
                    ? typingUsers.size === 1
                      ? `${Array.from(typingUsers.values())[0]} is typing...`
                      : `${Array.from(typingUsers.values()).slice(0, 2).join(', ')} and ${typingUsers.size - 2 > 0 ? `${typingUsers.size - 2} others` : 'another'} are typing...`
                    : 'Typing...'}
                </span>
              ) : conversation.isGroup ? (
                <span>{conversation.participants.length} members</span>
              ) : isOnline ? (
                <span className="text-emerald-500 font-medium">Online</span>
              ) : otherParticipant?.lastSeen ? (
                `Last seen ${formatDistanceToNow(new Date(otherParticipant.lastSeen), {
                  addSuffix: true,
                })}`
              ) : (
                'Offline'
              )}
            </p>
          </div>
        </div>

        {/* Action buttons (Mute, Group Settings, Block for 1-on-1, Delete conversation) */}
        <div className="flex items-center gap-1">
          {/* Mute / Unmute Toggle for both single and group */}
          <button
            onClick={handleToggleMute}
            disabled={isTogglingMute}
            title={isConversationMuted ? 'Unmute notifications' : 'Mute notifications'}
            className={`p-2 rounded-xl transition cursor-pointer ${
              isConversationMuted
                ? 'text-amber-500 bg-amber-500/10 hover:bg-amber-500/20'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {isConversationMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          </button>

          {/* Group Settings Button for group chat */}
          {conversation.isGroup && (
            <button
              onClick={() => setShowGroupSettings(true)}
              title="Group Settings & Members"
              className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <Settings className="w-4 h-4 text-primary" />
            </button>
          )}

          {/* Block / Unblock Toggle only for 1-on-1 */}
          {!conversation.isGroup && (
            <button
              onClick={() => setShowBlockConfirm(true)}
              title={isUserBlockedByMe ? 'Unblock user' : 'Block user'}
              className={`p-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                isUserBlockedByMe
                  ? 'bg-destructive text-destructive-foreground hover:opacity-90'
                  : 'hover:bg-muted text-muted-foreground hover:text-destructive'
              }`}
            >
              <Ban className="w-4 h-4" />
              <span className="hidden sm:inline">{isUserBlockedByMe ? 'Blocked' : 'Block'}</span>
            </button>
          )}

          {/* Delete entire conversation button */}
          <button
            onClick={() => setShowDeleteConvConfirm(true)}
            title="Delete this conversation"
            className="p-2 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Error alert toast */}
      {errorMessage && (
        <div className="bg-destructive text-destructive-foreground px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 animate-pop-in z-20">
          <ShieldAlert className="w-4 h-4" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Telegram Pattern Chat Background Feed */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 space-y-1 chat-pattern relative"
      >
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <span className="text-xs text-muted-foreground">Loading chat history...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
            <div className="w-16 h-16 rounded-3xl bg-card border border-border/80 flex items-center justify-center mb-3 shadow-xs">
              <Smile className="w-8 h-8 text-primary" />
            </div>
            <p className="text-sm font-semibold text-foreground">Say Hello!</p>
            <p className="text-xs mt-1 max-w-xs text-muted-foreground">
              Send a message, attach photos, videos, voice notes, or documents.
            </p>
          </div>
        ) : (
          renderMessagesWithDateSeparators()
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          onClick={() => scrollToBottom('smooth')}
          className="absolute right-6 bottom-20 z-20 p-2.5 rounded-full bg-card text-foreground border border-border shadow-lg hover:bg-muted transition duration-150 cursor-pointer"
        >
          <ChevronDown className="w-4 h-4 text-primary" />
        </button>
      )}

      {/* Typing indicator toast */}
      {typingUsers.size > 0 && (
        <div className="px-6 py-1.5 text-xs text-muted-foreground flex items-center gap-2 bg-card/70 border-t border-border/40 backdrop-blur-xs">
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:300ms]" />
          </div>
          <span className="font-medium text-foreground truncate max-w-xs">
            {Array.from(typingUsers.values()).join(', ')}
          </span>
          <span className="italic">
            {typingUsers.size === 1 ? 'is typing...' : 'are typing...'}
          </span>
        </div>
      )}

      {/* Blocked notification banner */}
      {isUserBlockedByMe ? (
        <div className="p-3 border-t border-border bg-destructive/10 text-center text-xs text-destructive font-medium flex items-center justify-center gap-2">
          <Ban className="w-4 h-4" />
          <span>You have blocked this contact. Unblock to send messages or media.</span>
        </div>
      ) : (
        /* Input Dock */
        <div className="p-3 border-t border-border bg-card/90 backdrop-blur-md">
          {/* Replying banner */}
          {replyingTo && (
            <div className="max-w-4xl mx-auto mb-2 p-2 rounded-xl bg-muted/60 border border-border/80 flex items-center justify-between animate-pop-in text-xs select-none">
              <div className="flex items-center gap-2 min-w-0 pr-2 border-l-2 border-primary pl-2">
                <CornerUpLeft className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                <div className="min-w-0 truncate">
                  <p className="font-semibold text-foreground truncate">
                    Replying to{' '}
                    <span className="text-primary font-bold">
                      {typeof replyingTo.senderId === 'object'
                        ? replyingTo.senderId.displayName || replyingTo.senderId.username
                        : 'user'}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {replyingTo.isDeleted
                      ? 'Message was deleted'
                      : replyingTo.mediaType && replyingTo.mediaType !== 'text'
                      ? `[${replyingTo.mediaType.toUpperCase()}] ${
                          replyingTo.fileName || replyingTo.content || ''
                        }`
                      : replyingTo.content || ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form onSubmit={handleSendMessage} className="flex items-center gap-2 max-w-4xl mx-auto">
            {/* File Picker */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              title="Attach Media or File"
              className="p-2.5 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer disabled:opacity-50 flex-shrink-0"
            >
              {isUploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
              ) : (
                <Paperclip className="w-5 h-5 hover:rotate-45 transition duration-200" />
              )}
            </button>

            {/* Text input */}
            <input
              ref={textInputRef}
              type="text"
              placeholder={replyingTo ? 'Write a reply...' : 'Write a message...'}
              value={inputText}
              onChange={handleInputChange}
              className="flex-1 bg-muted/70 hover:bg-muted focus:bg-background px-4 py-2.5 rounded-2xl text-sm border border-transparent focus:border-primary/40 focus:ring-2 focus:ring-primary/10 focus:outline-none transition-all placeholder:text-muted-foreground select-text"
            />

            {/* Send button */}
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="p-2.5 rounded-2xl bg-primary text-primary-foreground hover:opacity-90 active:scale-95 transition-all disabled:opacity-30 disabled:scale-100 cursor-pointer shadow-sm flex-shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Group Settings Modal */}
      {conversation.isGroup && showGroupSettings && (
        <GroupSettingsModal
          isOpen={showGroupSettings}
          conversation={conversation}
          onClose={() => setShowGroupSettings(false)}
          onUpdateConversation={(updated) => {
            if (onUpdateConversation) onUpdateConversation(updated);
          }}
          onLeaveGroup={(convId) => {
            setShowGroupSettings(false);
            if (onLeaveGroup) onLeaveGroup(convId);
          }}
        />
      )}

      {/* Delete Conversation Confirmation Modal */}
      {showDeleteConvConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in">
          <div className="bg-card text-card-foreground p-6 rounded-3xl border border-border shadow-2xl max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">Delete Conversation?</h3>
            <p className="text-xs text-muted-foreground mt-1 mb-5">
              This will permanently delete the entire conversation and all its messages. This cannot be undone.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowDeleteConvConfirm(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowDeleteConvConfirm(false);
                  onDeleteConversation(conversation._id);
                }}
                className="px-5 py-2 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 transition cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Modal */}
      {showBlockConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in">
          <div className="bg-card text-card-foreground p-6 rounded-3xl border border-border shadow-2xl max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-3">
              <Ban className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">
              {isUserBlockedByMe ? 'Unblock User?' : 'Block User?'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 mb-5">
              {isUserBlockedByMe
                ? `Do you want to unblock ${otherParticipant?.displayName || 'this user'}? You will be able to message each other again.`
                : `Blocked users will not be able to send you messages or call you.`}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowBlockConfirm(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleToggleBlock}
                disabled={blockLoading}
                className="px-5 py-2 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 transition cursor-pointer flex items-center gap-1.5"
              >
                {blockLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isUserBlockedByMe ? 'Yes, Unblock' : 'Yes, Block'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen In-App Media Viewer Modal */}
      <MediaViewerModal
        isOpen={!!mediaModalSrc}
        src={mediaModalSrc?.url || ''}
        alt={mediaModalSrc?.fileName}
        onClose={() => setMediaModalSrc(null)}
      />
    </div>
  );
};
