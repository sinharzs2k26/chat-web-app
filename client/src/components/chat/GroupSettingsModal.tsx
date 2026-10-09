'use client';

import React, { useState } from 'react';
import { Conversation, User } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { uploadMediaFile } from '@/lib/supabase';
import { API_URL } from '@/lib/config';
import {
  X,
  Users,
  Camera,
  Search,
  UserPlus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  LogOut,
  Check,
  Loader2,
  Edit2,
  Crown,
} from 'lucide-react';

interface GroupSettingsModalProps {
  isOpen: boolean;
  conversation: Conversation;
  onClose: () => void;
  onUpdateConversation: (updated: Conversation) => void;
  onLeaveGroup: (conversationId: string) => void;
}

export const GroupSettingsModal: React.FC<GroupSettingsModalProps> = ({
  isOpen,
  conversation,
  onClose,
  onUpdateConversation,
  onLeaveGroup,
}) => {
  const { user, token } = useAuth();
  const currentUserId = user?._id || user?.id || '';

  // Basic info states
  const [name, setName] = useState(conversation.name || '');
  const [groupAvatar, setGroupAvatar] = useState(conversation.groupAvatar || '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [savingInfo, setSavingInfo] = useState(false);

  // Add members states
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedToAdd, setSelectedToAdd] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isAddingMembers, setIsAddingMembers] = useState(false);

  // Status & Confirmation
  const [statusMsg, setStatusMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<User | null>(null);

  if (!isOpen) return null;

  // Helpers to resolve IDs
  const getUserId = (u: User | string) => (typeof u === 'object' ? u._id || u.id : u);

  const creatorId = conversation.creatorId
    ? getUserId(conversation.creatorId)
    : conversation.adminId
    ? getUserId(conversation.adminId)
    : '';

  const adminIdList = (conversation.adminIds || []).map(getUserId);
  if (creatorId && !adminIdList.includes(creatorId)) {
    adminIdList.push(creatorId);
  }

  const isCurrentUserAdmin = adminIdList.includes(currentUserId);
  const isCurrentUserCreator = creatorId === currentUserId;

  // Handle Photo upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPhoto(true);
    setStatusMsg(null);
    try {
      const res = await uploadMediaFile(file, 'avatars');
      if (res.publicUrl) {
        setGroupAvatar(res.publicUrl);
        // Persist update
        const patchRes = await fetch(`${API_URL}/api/conversations/${conversation._id}/group`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ groupAvatar: res.publicUrl }),
        });
        const data = await patchRes.json();
        if (patchRes.ok) {
          onUpdateConversation(data.conversation);
          setStatusMsg({ text: 'Group photo updated' });
        } else {
          setStatusMsg({ text: data.error || 'Failed to update photo', error: true });
        }
      } else {
        setStatusMsg({ text: res.error || 'Photo upload failed', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Upload failed', error: true });
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Handle Name save
  const handleSaveName = async () => {
    if (!name.trim() || name.trim() === conversation.name) {
      setIsEditingName(false);
      return;
    }

    setSavingInfo(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${API_URL}/api/conversations/${conversation._id}/group`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        onUpdateConversation(data.conversation);
        setIsEditingName(false);
        setStatusMsg({ text: 'Group name updated' });
      } else {
        setStatusMsg({ text: data.error || 'Failed to update name', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Failed to update name', error: true });
    } finally {
      setSavingInfo(false);
    }
  };

  // Search users to add
  const handleSearchUsers = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`${API_URL}/api/users/search?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        const currentMemberIds = new Set(conversation.participants.map(getUserId));
        const filtered = (data.users || []).filter(
          (u: User) => !currentMemberIds.has(getUserId(u))
        );
        setSearchResults(filtered);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleSelectToAdd = (u: User) => {
    const uId = getUserId(u);
    if (selectedToAdd.some((sel) => getUserId(sel) === uId)) {
      setSelectedToAdd(selectedToAdd.filter((sel) => getUserId(sel) !== uId));
    } else {
      setSelectedToAdd([...selectedToAdd, u]);
    }
  };

  const handleAddMembersSubmit = async () => {
    if (selectedToAdd.length === 0) return;

    setIsAddingMembers(true);
    setStatusMsg(null);
    try {
      const memberIds = selectedToAdd.map(getUserId);
      const res = await fetch(`${API_URL}/api/conversations/${conversation._id}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ memberIds }),
      });
      const data = await res.json();
      if (res.ok) {
        onUpdateConversation(data.conversation);
        setSelectedToAdd([]);
        setShowAddMembers(false);
        setSearchQuery('');
        setSearchResults([]);
        setStatusMsg({ text: 'Members added successfully' });
      } else {
        setStatusMsg({ text: data.error || 'Failed to add members', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Error adding members', error: true });
    } finally {
      setIsAddingMembers(false);
    }
  };

  // Remove a member
  const handleRemoveMember = async (targetUser: User) => {
    const targetId = getUserId(targetUser);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `${API_URL}/api/conversations/${conversation._id}/members/${targetId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (res.ok) {
        onUpdateConversation(data.conversation);
        setMemberToRemove(null);
        setStatusMsg({ text: `${targetUser.displayName} removed` });
      } else {
        setStatusMsg({ text: data.error || 'Failed to remove member', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Error removing member', error: true });
    }
  };

  // Toggle Admin status
  const handleToggleAdmin = async (targetUser: User, currentlyAdmin: boolean) => {
    const targetId = getUserId(targetUser);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `${API_URL}/api/conversations/${conversation._id}/admins/${targetId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ makeAdmin: !currentlyAdmin }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        onUpdateConversation(data.conversation);
        setStatusMsg({
          text: !currentlyAdmin
            ? `${targetUser.displayName} promoted to Admin`
            : `${targetUser.displayName} dismissed from Admin`,
        });
      } else {
        setStatusMsg({ text: data.error || 'Failed to update admin role', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Error updating role', error: true });
    }
  };

  // Leave Group
  const handleLeaveGroup = async () => {
    setStatusMsg(null);
    try {
      const res = await fetch(`${API_URL}/api/conversations/${conversation._id}/leave`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        onLeaveGroup(conversation._id);
        onClose();
      } else {
        setStatusMsg({ text: data.error || 'Failed to leave group', error: true });
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Error leaving group', error: true });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in select-none">
      <div className="w-full max-w-lg bg-card/95 text-card-foreground rounded-3xl shadow-2xl border border-border/80 p-6 relative backdrop-blur-xl max-h-[90vh] flex flex-col">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold tracking-tight mb-4 text-foreground flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          <span>Group Settings</span>
        </h2>

        {statusMsg && (
          <div
            className={`mb-3 p-2.5 rounded-xl text-xs font-medium ${
              statusMsg.error
                ? 'bg-destructive/10 border border-destructive/20 text-destructive'
                : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Header Info: Photo + Name */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted/30 border border-border/60">
            <div className="relative group w-16 h-16 rounded-full overflow-hidden border-2 border-primary/30 bg-muted flex items-center justify-center shadow-sm flex-shrink-0">
              {groupAvatar ? (
                <img src={groupAvatar} alt="Group" className="w-full h-full object-cover" />
              ) : (
                <Users className="w-8 h-8 text-primary/60" />
              )}
              <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition text-white text-[9px] gap-0.5">
                {isUploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Change</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  disabled={isUploadingPhoto}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex-1 min-w-0">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-sm rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    autoFocus
                  />
                  <button
                    onClick={handleSaveName}
                    disabled={savingInfo}
                    className="p-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition cursor-pointer"
                  >
                    {savingInfo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => {
                      setName(conversation.name || '');
                      setIsEditingName(false);
                    }}
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="truncate pr-2">
                    <h3 className="font-bold text-base text-foreground truncate">{conversation.name || 'Group Chat'}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {conversation.participants.length} members
                    </p>
                  </div>
                  <button
                    onClick={() => setIsEditingName(true)}
                    title="Change group name"
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Add Members Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Group Members ({conversation.participants.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAddMembers(!showAddMembers)}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showAddMembers ? 'Close' : 'Add Members'}</span>
              </button>
            </div>

            {/* Collapsible Add Members Panel */}
            {showAddMembers && (
              <div className="p-3.5 rounded-2xl bg-muted/40 border border-border space-y-3 animate-pop-in">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 absolute left-3 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchUsers(e.target.value)}
                    placeholder="Search people to add..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                {selectedToAdd.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedToAdd.map((u) => (
                      <span
                        key={getUserId(u)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium"
                      >
                        <span>{u.displayName}</span>
                        <button onClick={() => toggleSelectToAdd(u)} className="cursor-pointer hover:text-destructive">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="max-h-36 overflow-y-auto divide-y divide-border/40 rounded-xl border border-border/50">
                  {isSearching ? (
                    <div className="p-3 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> Searching...
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-3 text-center text-xs text-muted-foreground">
                      {searchQuery ? 'No eligible users found' : 'Type to search users'}
                    </div>
                  ) : (
                    searchResults.map((u) => {
                      const uId = getUserId(u);
                      const isSelected = selectedToAdd.some((sel) => getUserId(sel) === uId);
                      return (
                        <div
                          key={uId}
                          onClick={() => toggleSelectToAdd(u)}
                          className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition ${
                            isSelected ? 'bg-primary/10' : 'hover:bg-muted/60'
                          }`}
                        >
                          <div className="w-7 h-7 rounded-full overflow-hidden bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-xs text-primary flex-shrink-0">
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
                          {isSelected && <Check className="w-4 h-4 text-primary flex-shrink-0" />}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddMembersSubmit}
                    disabled={isAddingMembers || selectedToAdd.length === 0}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-xl shadow-xs hover:opacity-90 disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                  >
                    {isAddingMembers && <Loader2 className="w-3 h-3 animate-spin" />}
                    Confirm Add ({selectedToAdd.length})
                  </button>
                </div>
              </div>
            )}

            {/* Members List */}
            <div className="rounded-2xl border border-border/70 overflow-hidden divide-y divide-border/40">
              {conversation.participants.map((member) => {
                const memberId = getUserId(member);
                const isMemberCreator = memberId === creatorId;
                const isMemberAdmin = adminIdList.includes(memberId);
                const isSelf = memberId === currentUserId;

                return (
                  <div
                    key={memberId}
                    className="flex items-center justify-between p-3 hover:bg-muted/30 transition gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-xs text-primary flex-shrink-0">
                        {member.avatarUrl ? (
                          <img src={member.avatarUrl} alt={member.displayName} className="w-full h-full object-cover" />
                        ) : (
                          member.displayName?.charAt(0).toUpperCase() || '?'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {member.displayName} {isSelf && <span className="text-muted-foreground font-normal">(You)</span>}
                          </p>
                          {isMemberCreator && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-amber-500/10 text-amber-500 text-[10px] font-bold">
                              <Crown className="w-3 h-3" /> Creator
                            </span>
                          )}
                          {!isMemberCreator && isMemberAdmin && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-primary/10 text-primary text-[10px] font-semibold">
                              <ShieldCheck className="w-3 h-3" /> Admin
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">@{member.username}</p>
                      </div>
                    </div>

                    {/* Member actions (for Admins) */}
                    {isCurrentUserAdmin && !isSelf && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {/* Promote / Dismiss Admin (creator can never be demoted) */}
                        {!isMemberCreator && (
                          <button
                            type="button"
                            onClick={() => handleToggleAdmin(member, isMemberAdmin)}
                            title={isMemberAdmin ? 'Dismiss as Admin' : 'Make Group Admin'}
                            className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                              isMemberAdmin
                                ? 'hover:bg-amber-500/10 text-amber-500'
                                : 'hover:bg-primary/10 text-muted-foreground hover:text-primary'
                            }`}
                          >
                            <Shield className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Remove from group (Creator can never be removed) */}
                        {!isMemberCreator && (
                          <button
                            type="button"
                            onClick={() => setMemberToRemove(member)}
                            title="Remove from group"
                            className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Danger Zone: Leave Group */}
          <div className="pt-2 border-t border-border">
            {!confirmLeave ? (
              <button
                type="button"
                onClick={() => setConfirmLeave(true)}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 border border-destructive/20 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Exit / Leave Group</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/30 space-y-2.5 animate-pop-in">
                <p className="text-xs font-semibold text-destructive text-center">
                  Are you sure you want to exit this group?
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(false)}
                    className="px-3 py-1.5 text-xs rounded-xl hover:bg-muted text-muted-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleLeaveGroup}
                    className="px-4 py-1.5 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 cursor-pointer"
                  >
                    Yes, Leave Group
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Remove Member Confirmation Modal */}
        {memberToRemove && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in">
            <div className="bg-card text-card-foreground p-5 rounded-3xl border border-border shadow-2xl max-w-sm w-full text-center">
              <div className="w-10 h-10 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-2">
                <UserMinus className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-foreground">Remove Member?</h4>
              <p className="text-xs text-muted-foreground mt-1 mb-4">
                Remove <span className="font-semibold text-foreground">{memberToRemove.displayName}</span> from this group?
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setMemberToRemove(null)}
                  className="px-3 py-1.5 text-xs rounded-xl hover:bg-muted text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveMember(memberToRemove)}
                  className="px-4 py-1.5 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 cursor-pointer"
                >
                  Confirm Remove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
