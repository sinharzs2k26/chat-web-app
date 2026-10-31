'use client';

import React, { useState, useEffect } from 'react';
import { Conversation, User } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import {
  Search,
  LogOut,
  Settings,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  MessageSquare,
  ImageIcon,
  Video,
  Music,
  FileText,
  UserPlus,
  Trash2,
  AlertTriangle,
  Users,
  BellOff,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { format, isToday, isYesterday } from 'date-fns';
import { sounds } from '@/lib/sounds';
import { API_URL } from '@/lib/config';

interface SidebarProps {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  onSelectConversation: (conversation: Conversation) => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenCreateGroup: () => void;
  onStartNewChat: (user: User) => void;
  onDeleteConversation: (conversationId: string) => void;
  isLoading?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeConversation,
  onSelectConversation,
  onOpenProfile,
  onOpenSettings,
  onOpenCreateGroup,
  onStartNewChat,
  onDeleteConversation,
  isLoading = false,
}) => {
  const { user, token, logout } = useAuth();
  const { onlineUsers } = useSocket();
  const { theme, setTheme } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  // Logout confirmation modal
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Conversation delete confirmation
  const [convToDelete, setConvToDelete] = useState<string | null>(null);

  useEffect(() => {
    setSoundOn(sounds.isEnabled());
  }, []);

  const toggleSound = () => {
    const next = sounds.toggle();
    setSoundOn(next);
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`${API_URL}/api/users/search?q=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setSearchResults(data.users || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getOtherParticipant = (conv: Conversation): User | undefined => {
    return conv.participants.find((p) => (p._id || p.id) !== (user?._id || user?.id));
  };

  // 12-hour format with AM/PM
  const formatChatTime = (dateStr?: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isToday(date)) return format(date, 'h:mm a');
    if (isYesterday(date)) return 'Yesterday';
    return format(date, 'MM/dd/yy');
  };

  const renderLastMessageSnippet = (conv: Conversation) => {
    if (!conv.lastMessage) return <span className="italic">No messages yet</span>;

    const { mediaType, content } = conv.lastMessage;
    const isSenderMe =
      (typeof conv.lastMessage.senderId === 'object'
        ? conv.lastMessage.senderId._id || conv.lastMessage.senderId.id
        : conv.lastMessage.senderId) === (user?._id || user?.id);

    return (
      <span className="flex items-center gap-1 truncate">
        {isSenderMe && <span className="opacity-80 text-foreground font-medium">You: </span>}
        {mediaType === 'image' && <ImageIcon className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
        {mediaType === 'video' && <Video className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
        {mediaType === 'audio' && <Music className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
        {mediaType === 'file' && <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
        <span className="truncate">{content}</span>
      </span>
    );
  };

  return (
    <div className="flex flex-col h-full bg-card border-r border-border select-none w-full relative safe-bottom">
      {/* Header: Avatar only shows avatar (NO username in icon button) */}
      <div className="px-4 py-3.5 border-b border-border flex items-center justify-between bg-card/60 backdrop-blur-md safe-top">
        <div
          onClick={onOpenProfile}
          title="Edit Profile"
          className="flex items-center gap-3 cursor-pointer group hover:opacity-90 transition min-w-0"
        >
          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-tr from-primary/30 to-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary shadow-xs">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="Me" className="w-full h-full object-cover" />
              ) : (
                user?.displayName?.charAt(0).toUpperCase()
              )}
            </div>
            <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full ring-2 ring-card" />
          </div>

          <div className="flex flex-col text-left truncate">
            <span className="font-semibold text-sm leading-tight text-foreground truncate group-hover:text-primary transition">
              {user?.displayName}
            </span>
            <span className="text-[11px] text-muted-foreground truncate">{user?.bio || 'Available'}</span>
          </div>
        </div>

        {/* Action icons bar */}
        <div className="flex items-center gap-0.5 text-muted-foreground">
          <button
            onClick={toggleSound}
            title={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
            className="p-2 rounded-xl hover:bg-muted hover:text-foreground transition cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4 opacity-50" />}
          </button>

          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title="Toggle theme"
            className="p-2 rounded-xl hover:bg-muted hover:text-foreground transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* New Group Chat button */}
          <button
            onClick={onOpenCreateGroup}
            title="New Group Chat"
            className="p-2 rounded-xl hover:bg-muted hover:text-foreground transition cursor-pointer"
          >
            <Users className="w-4 h-4 text-primary" />
          </button>

          {/* Settings gear icon: Dedicated settings (change username, password, delete account) */}
          <button
            onClick={onOpenSettings}
            title="Account Settings"
            className="p-2 rounded-xl hover:bg-muted hover:text-foreground transition cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Logout with Confirmation */}
          <button
            onClick={() => setShowLogoutConfirm(true)}
            title="Sign Out"
            className="p-2 rounded-xl hover:bg-destructive/10 hover:text-destructive transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* WhatsApp / Telegram-style Search Bar */}
      <div className="p-3 border-b border-border/70 bg-card/40">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search chats or find people..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-muted/70 hover:bg-muted focus:bg-background rounded-xl border border-transparent focus:border-primary/30 focus:ring-2 focus:ring-primary/10 focus:outline-none transition-all placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {/* Conversations List / Search Results */}
      <div className="flex-1 overflow-y-auto divide-y divide-border/30">
        {isLoading ? (
          <div className="p-3 space-y-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                <div className="w-12 h-12 rounded-full bg-muted flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-muted rounded w-2/5" />
                  <div className="h-3 bg-muted/60 rounded w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : isSearching ? (
          <div>
            <div className="px-4 py-2.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider bg-muted/20">
              Users Found
            </div>
            {searchResults.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <Search className="w-8 h-8 opacity-20" />
                <span>No users match &ldquo;{searchQuery}&rdquo;</span>
              </div>
            ) : (
              searchResults.map((u) => {
                const uId = u._id || u.id;
                const isBlocked = user?.blockedUsers?.some((id) => (typeof id === 'object' ? (id as any)._id || (id as any).id : id) === uId);
                const isOnline = !isBlocked && onlineUsers.has(uId);
                return (
                  <div
                    key={u._id || u.id}
                    onClick={() => {
                      onStartNewChat(u);
                      setSearchQuery('');
                      setIsSearching(false);
                    }}
                    className="flex items-center gap-3.5 px-4 py-3 hover:bg-muted/50 active:bg-muted cursor-pointer transition group"
                  >
                    <div className="relative flex-shrink-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary shadow-xs">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt={u.displayName} className="w-full h-full object-cover" />
                        ) : (
                          u.displayName?.charAt(0).toUpperCase()
                        )}
                      </div>
                      {isOnline && (
                        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full ring-2 ring-card" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-foreground truncate">{u.displayName}</span>
                        <span className="text-[11px] text-muted-foreground">@{u.username}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{u.bio || 'Available'}</p>
                    </div>

                    <UserPlus className="w-4 h-4 text-primary opacity-60 group-hover:opacity-100 flex-shrink-0" />
                  </div>
                );
              })
            )}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center justify-center h-64 gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <p className="font-semibold text-foreground">No conversations yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">
                Search for friends by username in the bar above to start talking!
              </p>
            </div>
          </div>
        ) : (
          conversations.map((conv) => {
            const isGroup = !!conv.isGroup;
            const other = !isGroup ? getOtherParticipant(conv) : undefined;
            const otherId = other?._id || other?.id || '';
            const isBlocked = user?.blockedUsers?.some((id) => (typeof id === 'object' ? (id as any)._id || (id as any).id : id) === otherId);
            const isOnline = !isBlocked && other ? (other.isOnline || onlineUsers.has(otherId)) : false;
            const isSelected = activeConversation?._id === conv._id;
            const currentUserId = user?._id || user?.id || '';
            const unread = conv.unreadCounts?.[currentUserId] || 0;
            const title = isGroup ? conv.name || 'Group Chat' : other?.displayName || 'User';

            return (
              <div
                key={conv._id}
                onClick={() => onSelectConversation(conv)}
                className={`flex items-center gap-3.5 px-4 py-3 cursor-pointer transition-all duration-150 relative group ${
                  isSelected
                    ? 'bg-primary/10 border-l-4 border-primary'
                    : 'hover:bg-muted/40 active:bg-muted/70'
                }`}
              >
                <div className="relative flex-shrink-0">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-tr from-muted to-muted/40 border border-border flex items-center justify-center font-bold text-primary shadow-xs">
                    {isGroup ? (
                      conv.groupAvatar ? (
                        <img src={conv.groupAvatar} alt={title} className="w-full h-full object-cover" />
                      ) : (
                        <Users className="w-6 h-6 text-primary" />
                      )
                    ) : other?.avatarUrl ? (
                      <img src={other.avatarUrl} alt={other.displayName} className="w-full h-full object-cover" />
                    ) : (
                      other?.displayName?.charAt(0).toUpperCase() || '?'
                    )}
                  </div>
                  {!isGroup && isOnline && (
                    <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 rounded-full ring-2 ring-card" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className={`font-semibold text-sm truncate ${isSelected ? 'text-primary' : 'text-foreground'}`}>
                      {title}
                    </span>
                    {conv.lastMessage && (
                      <span className={`text-[11px] flex-shrink-0 ${unread > 0 ? 'text-primary font-semibold' : 'text-muted-foreground'}`}>
                        {formatChatTime(conv.lastMessage.createdAt)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className={`text-xs truncate ${unread > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                      {renderLastMessageSnippet(conv)}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {(conv.mutedBy || []).includes(currentUserId) && (
                        <BellOff className="w-3.5 h-3.5 text-muted-foreground/70" />
                      )}
                      {unread > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center shadow-xs">
                          {unread}
                        </span>
                      )}
                      {/* Delete conversation action on hover */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConvToDelete(conv._id);
                        }}
                        title="Delete conversation"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Logout Confirmation Dialog */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in">
          <div className="bg-card text-card-foreground p-6 rounded-3xl border border-border shadow-2xl max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-3">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">Sign Out</h3>
            <p className="text-xs text-muted-foreground mt-1 mb-5">
              Are you sure you want to log out of your session?
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowLogoutConfirm(false);
                  logout();
                }}
                className="px-5 py-2 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 transition cursor-pointer"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Conversation Confirmation Dialog */}
      {convToDelete && (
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
                onClick={() => setConvToDelete(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (convToDelete) onDeleteConversation(convToDelete);
                  setConvToDelete(null);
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
    </div>
  );
};
