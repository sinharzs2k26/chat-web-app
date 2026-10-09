'use client';

import React, { useState } from 'react';
import { User, Conversation } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { uploadMediaFile } from '@/lib/supabase';
import { API_URL } from '@/lib/config';
import {
  X,
  Users,
  Search,
  Check,
  Camera,
  Loader2,
  CheckCircle2,
} from 'lucide-react';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated: (group: Conversation) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  onGroupCreated,
}) => {
  const { user, token } = useAuth();
  const [groupName, setGroupName] = useState('');
  const [groupAvatar, setGroupAvatar] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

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
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleSelectUser = (u: User) => {
    const uId = u._id || u.id;
    const exists = selectedUsers.some((sel) => (sel._id || sel.id) === uId);
    if (exists) {
      setSelectedUsers(selectedUsers.filter((sel) => (sel._id || sel.id) !== uId));
    } else {
      setSelectedUsers([...selectedUsers, u]);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const res = await uploadMediaFile(file, 'avatars');
      if (res.publicUrl) {
        setGroupAvatar(res.publicUrl);
      } else if (res.error) {
        setError(res.error);
      }
    } catch (err: any) {
      setError(err?.message || 'Avatar upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!groupName.trim()) {
      setError('Please provide a group name');
      return;
    }

    if (selectedUsers.length === 0) {
      setError('Please select at least 1 member to add');
      return;
    }

    setIsSubmitting(true);
    try {
      const participantIds = selectedUsers.map((u) => u._id || u.id);
      const res = await fetch(`${API_URL}/api/conversations/group`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: groupName.trim(),
          groupAvatar: groupAvatar.trim(),
          participantIds,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create group');
      } else {
        onGroupCreated(data.conversation);
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Error creating group');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in select-none">
      <div className="w-full max-w-md bg-card/95 text-card-foreground rounded-3xl shadow-2xl border border-border/80 p-6 relative backdrop-blur-xl max-h-[90vh] flex flex-col">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold tracking-tight mb-4 text-foreground flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          <span>New Group Chat</span>
        </h2>

        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateGroup} className="flex flex-col flex-1 overflow-hidden gap-4">
          {/* Avatar & Group Name input row */}
          <div className="flex items-center gap-3">
            <div className="relative group w-14 h-14 rounded-full overflow-hidden border-2 border-primary/30 bg-muted flex items-center justify-center shadow-sm flex-shrink-0">
              {groupAvatar ? (
                <img src={groupAvatar} alt="Group" className="w-full h-full object-cover" />
              ) : (
                <Users className="w-6 h-6 text-primary/60" />
              )}
              <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition text-white text-[9px] gap-0.5">
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex-1 min-w-0">
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition"
              />
            </div>
          </div>

          {/* Selected user chips */}
          {selectedUsers.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-1 bg-muted/30 rounded-xl border border-border/50">
              {selectedUsers.map((u) => {
                const uId = u._id || u.id;
                return (
                  <span
                    key={uId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium"
                  >
                    <span>{u.displayName}</span>
                    <button
                      type="button"
                      onClick={() => toggleSelectUser(u)}
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {/* Search participants */}
          <div className="flex flex-col flex-1 min-h-0">
            <div className="relative flex items-center mb-2">
              <Search className="w-4 h-4 absolute left-3 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search people to add..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-muted/40 focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
              />
            </div>

            {/* User candidates list */}
            <div className="flex-1 overflow-y-auto divide-y divide-border/40 rounded-xl border border-border/50 max-h-48">
              {isSearching ? (
                <div className="p-4 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" /> Searching...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  {searchQuery ? 'No users found' : 'Type a username or name to search'}
                </div>
              ) : (
                searchResults.map((u) => {
                  const uId = u._id || u.id;
                  const isSelected = selectedUsers.some((sel) => (sel._id || sel.id) === uId);
                  return (
                    <div
                      key={uId}
                      onClick={() => toggleSelectUser(u)}
                      className={`flex items-center gap-3 px-3 py-2 cursor-pointer transition ${
                        isSelected ? 'bg-primary/10' : 'hover:bg-muted/50'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full overflow-hidden bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-xs text-primary flex-shrink-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt={u.displayName} className="w-full h-full object-cover" />
                        ) : (
                          u.displayName?.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{u.displayName}</p>
                        <p className="text-[10px] text-muted-foreground truncate">@{u.username}</p>
                      </div>
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-border flex-shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted text-muted-foreground transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !groupName.trim() || selectedUsers.length === 0}
              className="px-5 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded-xl shadow-md shadow-primary/20 hover:opacity-90 active:scale-95 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Create Group ({selectedUsers.length + 1})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
