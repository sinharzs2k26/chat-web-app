export type MediaType = 'text' | 'image' | 'audio' | 'video' | 'file';

export interface Reaction {
  emoji: string;
  userId: string;
}

export interface User {
  id: string;
  _id?: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  isOnline: boolean;
  lastSeen: string;
  blockedUsers?: string[];
}

export interface Conversation {
  _id: string;
  participants: User[];
  isGroup?: boolean;
  name?: string;
  groupAvatar?: string;
  creatorId?: string | User;
  adminIds?: (string | User)[];
  adminId?: string | User;
  mutedBy?: string[];
  lastMessage?: {
    senderId: string | User;
    content: string;
    mediaType: MediaType;
    createdAt: string;
  };
  unreadCounts?: Record<string, number>;
  updatedAt: string;
  createdAt: string;
}

export interface Message {
  _id: string;
  conversationId: string;
  senderId: User | string;
  content: string;
  mediaType: MediaType;
  fileName?: string;
  fileSize?: number;
  isEdited: boolean;
  isDeleted: boolean;
  replyTo?: {
    _id: string;
    content: string;
    mediaType: MediaType;
    fileName?: string;
    isDeleted?: boolean;
    senderId?: User | string;
  } | string | null;
  readBy: string[];
  reactions?: Reaction[];
  createdAt: string;
  updatedAt: string;
  tempId?: string;
  pending?: boolean;
  animate?: boolean;
}
