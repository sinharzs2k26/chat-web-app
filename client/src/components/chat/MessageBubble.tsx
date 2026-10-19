'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Message } from '@/types';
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
  Reply,
  CornerUpLeft,
} from 'lucide-react';
import { formatFileSize } from '@/lib/utils';

interface MessageBubbleProps {
  message: Message;
  isMe: boolean;
  isGroup?: boolean;
  isHighlighted?: boolean;
  currentUserId: string;
  onEdit: (messageId: string, newContent: string) => void;
  onDelete: (messageId: string) => void;
  onReact: (messageId: string, emoji: string) => void;
  onReply: (message: Message) => void;
  onJumpToMessage?: (messageId: string) => void;
  onOpenMediaModal: (url: string, fileName?: string) => void;
}

const COMMON_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isGroup = false,
  isHighlighted = false,
  currentUserId,
  onEdit,
  onDelete,
  onReact,
  onReply,
  onJumpToMessage,
  onOpenMediaModal,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [mobilePopupOpen, setMobilePopupOpen] = useState(false);
  const [popupPlacement, setPopupPlacement] = useState<'top' | 'bottom'>('top');

  // Swipe handling for mobile reply shortcut
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchDeltaX, setTouchDeltaX] = useState<number>(0);
  const isSwipingRef = useRef(false);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const desktopActionsRef = useRef<HTMLDivElement>(null);

  // 12-hour format
  const formattedTime = message.createdAt ? format(new Date(message.createdAt), 'h:mm a') : '';

  const isMedia =
    message.mediaType === 'image' ||
    message.mediaType === 'video' ||
    message.mediaType === 'audio' ||
    message.mediaType === 'file';

  // Desktop outside-click dismiss for reaction picker & 3-dots menu
  useEffect(() => {
    if (!showMenu && !showReactionPicker) return;

    const handleDocumentMouseDown = (e: MouseEvent) => {
      if (desktopActionsRef.current && !desktopActionsRef.current.contains(e.target as Node)) {
        setShowMenu(false);
        setShowReactionPicker(false);
      }
    };

    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown);
    };
  }, [showMenu, showReactionPicker]);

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
      const rUserId =
        typeof r.userId === 'object' ? (r.userId as any)._id || (r.userId as any).id : r.userId;
      if (rUserId === currentUserId) {
        existing.userReacted = true;
      }
      map.set(r.emoji, existing);
    }
    map.forEach((val, emoji) => {
      groupedReactions.push({ emoji, count: val.count, userReacted: val.userReacted });
    });
  }

  // Mobile swipe gestures: swipe right for received message, swipe left for sent message
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
    setTouchDeltaX(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const currentX = e.touches[0].clientX;
    const diff = currentX - touchStartX;
    if (Math.abs(diff) > 10) {
      isSwipingRef.current = true;
    }
    if (!isMe && diff > 0 && diff < 80) {
      setTouchDeltaX(diff);
    } else if (isMe && diff < 0 && diff > -80) {
      setTouchDeltaX(diff);
    }
  };

  const handleTouchEnd = () => {
    if (!isMe && touchDeltaX > 45) {
      onReply(message);
    } else if (isMe && touchDeltaX < -45) {
      onReply(message);
    }
    setTouchStartX(null);
    setTouchDeltaX(0);
    setTimeout(() => {
      isSwipingRef.current = false;
    }, 150);
  };

  const handleBubbleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (message.isDeleted) return;
    if (isSwipingRef.current) return;

    if (!mobilePopupOpen && bubbleRef.current) {
      const rect = bubbleRef.current.getBoundingClientRect();
      // If bubble is closer than 220px to top of viewport, flip popup downward
      if (rect.top < 220) {
        setPopupPlacement('bottom');
      } else {
        setPopupPlacement('top');
      }
    }
    setMobilePopupOpen((prev) => !prev);
  };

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
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex flex-col gap-2 min-w-[220px] py-1"
        >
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

    return (
      <div className="space-y-1.5">
        {/* Reply snippet if message is replying to another message */}
        {message.replyTo && typeof message.replyTo === 'object' && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (typeof message.replyTo === 'object' && message.replyTo?._id && onJumpToMessage) {
                onJumpToMessage(message.replyTo._id);
              }
            }}
            title="Jump to message"
            className={`p-2 rounded-xl text-xs border-l-3 select-none mb-1.5 cursor-pointer transition hover:opacity-90 active:scale-[0.99] ${
              isMe
                ? 'bg-black/15 border-white text-white hover:bg-black/25'
                : 'bg-muted/80 border-primary text-foreground hover:bg-muted'
            }`}
          >
            <p className="font-bold text-[11px] text-primary truncate flex items-center gap-1">
              <CornerUpLeft className="w-3 h-3 inline" />
              {typeof message.replyTo.senderId === 'object' && message.replyTo.senderId !== null
                ? message.replyTo.senderId.displayName || message.replyTo.senderId.username
                : 'Someone'}
            </p>
            <p className="line-clamp-2 text-[11px] opacity-85 mt-0.5">
              {message.replyTo.isDeleted
                ? 'Message was deleted'
                : message.replyTo.mediaType && message.replyTo.mediaType !== 'text'
                ? `[${message.replyTo.mediaType.toUpperCase()}] ${
                    message.replyTo.fileName || message.replyTo.content || ''
                  }`
                : message.replyTo.content || ''}
            </p>
          </div>
        )}

        {/* Media content */}
        {(() => {
          switch (message.mediaType) {
            case 'image':
              return (
                <div className="-mx-1 -mt-1">
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenMediaModal(message.content, message.fileName);
                    }}
                    className="overflow-hidden rounded-xl border border-black/5 dark:border-white/5 relative group cursor-pointer inline-block max-w-full"
                  >
                    <img
                      src={message.content}
                      alt={message.fileName || 'Photo'}
                      className="max-h-96 w-auto max-w-full object-contain rounded-xl transition duration-200 group-hover:opacity-95"
                    />
                  </div>
                  {message.fileName && (
                    <span className="text-[11px] opacity-80 block truncate max-w-[240px] px-1 font-medium mt-1">
                      {message.fileName}
                    </span>
                  )}
                </div>
              );

            case 'video':
              return (
                <div className="-mx-1 -mt-1">
                  <video
                    src={message.content}
                    controls
                    className="max-h-96 w-auto max-w-full rounded-xl bg-black"
                  />
                  {message.fileName && (
                    <span className="text-[11px] opacity-80 block truncate max-w-[240px] px-1 font-medium mt-1">
                      {message.fileName}
                    </span>
                  )}
                </div>
              );

            case 'audio':
              return (
                <div className="flex flex-col gap-2 min-w-[220px] sm:min-w-[260px] p-1">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <div className="p-1.5 rounded-full bg-primary/20 text-primary">
                      <Music className="w-3.5 h-3.5" />
                    </div>
                    <span className="truncate">{message.fileName || 'Audio Message'}</span>
                  </div>
                  <audio src={message.content} controls className="w-full h-8" />
                </div>
              );

            case 'file':
              return (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownload(message.content, message.fileName);
                  }}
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
        })()}
      </div>
    );
  };

  return (
    <div
      id={message._id ? `msg-${message._id}` : undefined}
      className={`group flex items-end gap-1.5 mb-2 relative ${
        isMe ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* DESKTOP ACTIONS: Hover toolbar (hidden on mobile) */}
      {!message.isDeleted && (
        <div
          ref={desktopActionsRef}
          className={`hidden sm:flex items-center gap-0.5 transition-all duration-150 self-center opacity-0 group-hover:opacity-100 ${
            isMe ? 'order-1' : 'order-3'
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
                    }}
                    className="hover:scale-125 p-1 text-base transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick Reply button for desktop */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReply(message);
            }}
            title="Reply"
            className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <Reply className="w-4 h-4" />
          </button>

          {/* Received Media -> Download Button instead of 3-dots */}
          {!isMe && isMedia && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDownload(message.content, message.fileName);
              }}
              title="Download media"
              className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          )}

          {/* Sent Messages -> 3-dots Menu for Edit / Download / Unsend */}
          {isMe && (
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
                  {/* Download option for sent media */}
                  {isMedia && (
                    <button
                      onClick={() => {
                        handleDownload(message.content, message.fileName);
                        setShowMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-muted transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-primary" /> Download
                    </button>
                  )}

                  {/* Edit for sent text messages */}
                  {message.mediaType === 'text' && (
                    <button
                      onClick={() => {
                        setIsEditing(true);
                        setShowMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-muted transition cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-primary" /> Edit
                    </button>
                  )}

                  {/* Unsend message */}
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      setShowDeleteConfirm(true);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-destructive hover:bg-destructive/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Unsend
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bubble Container */}
      <div
        ref={bubbleRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onReply(message);
        }}
        onClick={handleBubbleClick}
        style={{
          transform: touchDeltaX !== 0 ? `translateX(${touchDeltaX}px)` : undefined,
          transition: touchStartX === null ? 'transform 0.18s ease-out' : undefined,
        }}
        className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 relative shadow-xs duration-150 cursor-pointer sm:cursor-default ${
          isHighlighted ? 'animate-message-highlight ring-2 ring-primary' : ''
        } ${
          message.animate
            ? isMe
              ? 'animate-message-sent'
              : 'animate-message-received'
            : ''
        } ${
          isMe
            ? 'bg-chat-bubble-user text-primary-foreground rounded-br-xs order-2 shadow-primary/10'
            : 'bg-chat-bubble-other text-card-foreground border border-border/60 rounded-bl-xs shadow-xs'
        } ${mobilePopupOpen ? 'ring-2 ring-primary/40' : ''}`}
      >
        {/* Group sender tag */}
        {isGroup && !isMe && typeof message.senderId === 'object' && (
          <p className="text-[11px] font-bold text-primary mb-1 select-none truncate">
            {message.senderId.displayName || message.senderId.username}
          </p>
        )}

        {renderContent()}

        {/* Timestamp & Seen checkmarks */}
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
                onClick={(e) => {
                  e.stopPropagation();
                  onReact(message._id, emoji);
                }}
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

        {/* Full-screen backdrop for outside click/tap dismiss on mobile */}
        {mobilePopupOpen && (
          <div
            className="fixed inset-0 z-30 bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              setMobilePopupOpen(false);
            }}
          />
        )}

        {/* MOBILE POPUP: Triggered upon touching any message */}
        {mobilePopupOpen && !message.isDeleted && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`sm:hidden absolute z-40 bg-card/95 text-card-foreground border border-border/80 shadow-2xl backdrop-blur-xl rounded-2xl p-2.5 animate-pop-in ${
              popupPlacement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
            } ${
              isMe ? 'right-0' : 'left-0'
            } min-w-[210px] max-w-[calc(100vw-2rem)]`}
          >
            {/* Top row: Emojis directly displayed */}
            <div className="flex items-center justify-around gap-1 pb-2 border-b border-border/60">
              {COMMON_REACTIONS.map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReact(message._id, emoji);
                    setMobilePopupOpen(false);
                  }}
                  className="p-1 text-lg hover:scale-125 transition-transform cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Bottom options: Reply, Download, Edit, Unsend */}
            <div className="pt-2 space-y-1 text-xs">
              {/* Reply */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReply(message);
                  setMobilePopupOpen(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl text-left flex items-center gap-2.5 hover:bg-muted transition font-medium cursor-pointer"
              >
                <Reply className="w-3.5 h-3.5 text-primary" />
                <span>Reply</span>
              </button>

              {/* Download if media */}
              {isMedia && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownload(message.content, message.fileName);
                    setMobilePopupOpen(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl text-left flex items-center gap-2.5 hover:bg-muted transition font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-primary" />
                  <span>Download</span>
                </button>
              )}

              {/* Edit for sent text messages */}
              {isMe && message.mediaType === 'text' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsEditing(true);
                    setMobilePopupOpen(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl text-left flex items-center gap-2.5 hover:bg-muted transition font-medium cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-primary" />
                  <span>Edit</span>
                </button>
              )}

              {/* Unsend for sent messages */}
              {isMe && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobilePopupOpen(false);
                    setShowDeleteConfirm(true);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl text-left flex items-center gap-2.5 text-destructive hover:bg-destructive/10 transition font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Unsend</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Unsend Confirmation Modal */}
      {showDeleteConfirm && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in"
        >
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
                Unsend for Everyone
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
