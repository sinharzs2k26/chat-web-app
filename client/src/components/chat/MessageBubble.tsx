'use client';

import React, { useState } from 'react';
import { Message, Reaction } from '@/types';
import { format } from 'date-fns';
import {
  FileText,
  Download,
  MoreHorizontal,
  Edit2,
  Trash2,
  Check,
  CheckCheck,
  Music,
  Smile,
  AlertTriangle,
} from 'lucide-react';
import { formatFileSize } from '@/lib/utils';

interface MessageBubbleProps {
  message: Message;
  isMe: boolean;
  isGroup?: boolean;
  currentUserId: string;
  onEdit: (messageId: string, newContent: string) => void;
  onDelete: (messageId: string) => void;
  onReact: (messageId: string, emoji: string) => void;
}

const COMMON_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isGroup = false,
  currentUserId,
  onEdit,
  onDelete,
  onReact,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [mobileActionsActive, setMobileActionsActive] = useState(false);

  // 12-hour format with AM/PM
  const formattedTime = message.createdAt
    ? format(new Date(message.createdAt), 'h:mm a')
    : '';

  const handleSaveEdit = () => {
    if (editContent.trim() && editContent !== message.content) {
      onEdit(message._id, editContent);
    }
    setIsEditing(false);
  };

  const handleDownload = async (url: string, name?: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = name || 'download';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);
    } catch {
      // Fallback
      window.open(url, '_blank');
    }
  };

  // Group reactions by emoji
  const groupedReactions: { emoji: string; count: number; userReacted: boolean }[] = [];
  if (message.reactions && message.reactions.length > 0) {
    const map = new Map<string, { count: number; userReacted: boolean }>();
    for (const r of message.reactions) {
      const existing = map.get(r.emoji) || { count: 0, userReacted: false };
      existing.count += 1;
      const rUserId = typeof r.userId === 'object' ? (r.userId as any)._id || (r.userId as any).id : r.userId;
      if (rUserId === currentUserId) {
        existing.userReacted = true;
      }
      map.set(r.emoji, existing);
    }
    map.forEach((val, emoji) => {
      groupedReactions.push({ emoji, count: val.count, userReacted: val.userReacted });
    });
  }

  const renderContent = () => {
    if (message.isDeleted) {
      return (
        <span className="italic text-xs opacity-75 flex items-center gap-1.5 py-0.5">
          <Trash2 className="w-3.5 h-3.5 opacity-50" />
          This message was deleted
        </span>
      );
    }

    if (isEditing) {
      return (
        <div className="flex flex-col gap-2 min-w-[220px] py-1">
          <input
            type="text"
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            className="w-full text-sm px-3 py-1.5 bg-background text-foreground rounded-lg border border-border focus:ring-2 focus:ring-primary/30 focus:outline-none"
            autoFocus
          />
          <div className="flex justify-end gap-1.5 text-xs">
            <button
              onClick={() => setIsEditing(false)}
              className="px-2.5 py-1 rounded-md hover:bg-muted text-muted-foreground transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveEdit}
              className="px-3 py-1 bg-primary text-primary-foreground rounded-md font-medium shadow-xs hover:opacity-90 transition cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      );
    }

    switch (message.mediaType) {
      case 'image':
        return (
          <div className="space-y-1.5 -mx-1 -mt-1">
            <a
              href={message.content}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-xl border border-black/5 dark:border-white/5 relative group"
            >
              <img
                src={message.content}
                alt={message.fileName || 'Photo'}
                className="max-w-[260px] sm:max-w-[340px] max-h-80 w-auto object-cover rounded-xl transition duration-200 group-hover:scale-[1.01]"
              />
            </a>
            {message.fileName && (
              <span className="text-[11px] opacity-80 block truncate max-w-[240px] px-1 font-medium">
                {message.fileName}
              </span>
            )}
          </div>
        );

      case 'video':
        return (
          <div className="space-y-1 -mx-1 -mt-1">
            <video
              src={message.content}
              controls
              className="max-w-[260px] sm:max-w-[340px] max-h-80 rounded-xl bg-black"
            />
            {message.fileName && (
              <span className="text-[11px] opacity-80 block truncate max-w-[240px] px-1 font-medium">
                {message.fileName}
              </span>
            )}
          </div>
        );

      case 'audio':
        return (
          <div className="flex flex-col gap-2 min-w-[240px] sm:min-w-[280px] p-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <div className="p-1.5 rounded-full bg-primary/20 text-primary">
                <Music className="w-3.5 h-3.5" />
              </div>
              <span className="truncate">{message.fileName || 'Voice Note / Audio'}</span>
            </div>
            <audio src={message.content} controls className="w-full h-8" />
          </div>
        );

      case 'file':
        return (
          <div
            onClick={() => handleDownload(message.content, message.fileName)}
            className={`flex items-center gap-3 p-2.5 rounded-xl border transition cursor-pointer group ${
              isMe
                ? 'bg-white/10 hover:bg-white/15 border-white/15'
                : 'bg-muted/60 hover:bg-muted border-border/80'
            }`}
          >
            <div className="p-2.5 rounded-xl bg-primary text-primary-foreground shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0 pr-1">
              <p className="text-xs font-semibold truncate max-w-[170px] group-hover:underline">
                {message.fileName || 'Document'}
              </p>
              {message.fileSize && (
                <span className="text-[10px] opacity-75">
                  {formatFileSize(message.fileSize)}
                </span>
              )}
            </div>
            <div className="p-1.5 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-primary group-hover:text-primary-foreground transition">
              <Download className="w-4 h-4" />
            </div>
          </div>
        );

      case 'text':
      default:
        return (
          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed select-text font-normal">
            {message.content}
          </p>
        );
    }
  };

  const isMedia = message.mediaType === 'image' || message.mediaType === 'video' || message.mediaType === 'audio' || message.mediaType === 'file';

  return (
    <div
      className={`group flex items-end gap-1.5 mb-2 relative ${
        isMe ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* Action buttons (3 dots & reaction button) */}
      {!message.isDeleted && (
        <div
          className={`flex items-center gap-0.5 transition-all duration-150 self-center ${
            isMe ? 'order-1' : 'order-3'
          } ${
            mobileActionsActive
              ? 'opacity-100 pointer-events-auto scale-100'
              : 'opacity-0 pointer-events-none scale-95 sm:pointer-events-auto sm:scale-100 sm:group-hover:opacity-100'
          }`}
        >
          {/* Reaction trigger */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowReactionPicker(!showReactionPicker);
                setShowMenu(false);
              }}
              title="Add reaction"
              className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <Smile className="w-4 h-4" />
            </button>

            {/* Emoji quick reaction popover */}
            {showReactionPicker && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-8 left-0 sm:left-auto bg-card border border-border shadow-xl rounded-full px-2 py-1 flex items-center gap-1 z-30 animate-pop-in"
              >
                {COMMON_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      onReact(message._id, emoji);
                      setShowReactionPicker(false);
                      setMobileActionsActive(false);
                    }}
                    className="hover:scale-125 p-1 text-base transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3-dots Menu */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(!showMenu);
                setShowReactionPicker(false);
              }}
              className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMenu && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 bottom-7 bg-popover text-popover-foreground border border-border shadow-xl rounded-xl py-1.5 w-36 z-30 text-xs backdrop-blur-md"
              >
                {/* Download option for media */}
                {isMedia && (
                  <button
                    onClick={() => {
                      handleDownload(message.content, message.fileName);
                      setShowMenu(false);
                      setMobileActionsActive(false);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-muted transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-primary" /> Download
                  </button>
                )}

                {/* Edit for text if sender */}
                {isMe && message.mediaType === 'text' && (
                  <button
                    onClick={() => {
                      setIsEditing(true);
                      setShowMenu(false);
                      setMobileActionsActive(false);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-muted transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-primary" /> Edit
                  </button>
                )}

                {/* Unsend / Delete if sender */}
                {isMe && (
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      setShowDeleteConfirm(true);
                      setMobileActionsActive(false);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-destructive hover:bg-destructive/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Unsend
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bubble Container */}
      <div
        onClick={() => {
          if (!message.isDeleted) {
            setMobileActionsActive(!mobileActionsActive);
          }
        }}
        className={`max-w-[78%] sm:max-w-[65%] rounded-2xl px-3.5 py-2 relative shadow-xs transition-all duration-150 cursor-pointer sm:cursor-default ${
          message.animate
            ? isMe
              ? 'animate-message-sent'
              : 'animate-message-received'
            : ''
        } ${
          isMe
            ? 'bg-chat-bubble-user text-primary-foreground rounded-br-xs order-2 shadow-primary/10'
            : 'bg-chat-bubble-other text-card-foreground border border-border/60 rounded-bl-xs shadow-xs'
        } ${mobileActionsActive ? 'ring-2 ring-primary/40' : ''}`}
      >
        {/* In group chats, show sender display name above incoming bubble */}
        {isGroup && !isMe && typeof message.senderId === 'object' && (
          <p className="text-[11px] font-bold text-primary mb-1 select-none truncate">
            {message.senderId.displayName || message.senderId.username}
          </p>
        )}

        {renderContent()}

        {/* Timestamp & Delivery status */}
        <div
          className={`flex items-center justify-end gap-1 mt-1 text-[10px] select-none ${
            isMe ? 'text-primary-foreground/80' : 'text-muted-foreground'
          }`}
        >
          {message.isEdited && !message.isDeleted && (
            <span className="italic text-[9px] opacity-80">edited</span>
          )}
          <span>{formattedTime}</span>
          {isMe && (
            <span className="ml-0.5">
              {message.readBy && message.readBy.length > 1 ? (
                <CheckCheck className="w-3.5 h-3.5 text-sky-200 inline" />
              ) : (
                <Check className="w-3.5 h-3.5 inline opacity-80" />
              )}
            </span>
          )}
        </div>

        {/* Reaction badges pill below bubble */}
        {groupedReactions.length > 0 && !message.isDeleted && (
          <div className="absolute -bottom-3.5 left-2 flex items-center gap-1 z-10">
            {groupedReactions.map(({ emoji, count, userReacted }) => (
              <button
                key={emoji}
                onClick={() => onReact(message._id, emoji)}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs border shadow-xs transition cursor-pointer ${
                  userReacted
                    ? 'bg-primary/20 border-primary text-foreground'
                    : 'bg-card text-foreground border-border hover:bg-muted'
                }`}
              >
                <span>{emoji}</span>
                {count > 1 && <span className="text-[10px] font-semibold">{count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Unsend Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in">
          <div className="bg-card text-card-foreground p-6 rounded-3xl border border-border shadow-2xl max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">Unsend Message?</h3>
            <p className="text-xs text-muted-foreground mt-1 mb-5">
              Are you sure you want to unsend this message for everyone?
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onDelete(message._id);
                  setShowDeleteConfirm(false);
                }}
                className="px-5 py-2 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 transition cursor-pointer"
              >
                Yes, Unsend
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
