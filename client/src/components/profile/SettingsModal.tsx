'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { X, KeyRound, AtSign, Trash2, AlertTriangle, Check, Loader2, Eye, EyeOff } from 'lucide-react';
import { API_URL } from '@/lib/config';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { user, token, updateUser, logout } = useAuth();

  // Change username
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [usernameMsg, setUsernameMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // Delete account confirmation
  const [deleteAccountPass, setDeleteAccountPass] = useState('');
  const [showDeletePass, setShowDeletePass] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!isOpen || !user) return null;

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameMsg(null);
    if (!newUsername.trim() || newUsername.trim() === user.username) return;

    setUsernameLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/users/username`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newUsername: newUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUsernameMsg({ text: data.error || 'Failed to update username', error: true });
      } else {
        updateUser({ username: data.user.username });
        setUsernameMsg({ text: 'Username updated successfully!', error: false });
      }
    } catch (err: any) {
      setUsernameMsg({ text: err?.message || 'Error updating username', error: true });
    } finally {
      setUsernameLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ text: 'New passwords do not match', error: true });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMsg({ text: 'New password must be at least 6 characters', error: true });
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/users/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordMsg({ text: data.error || 'Failed to change password', error: true });
      } else {
        setPasswordMsg({ text: 'Password changed successfully!', error: false });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      setPasswordMsg({ text: err?.message || 'Error changing password', error: true });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    if (!deleteAccountPass) return;

    setDeleteLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/users/account`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: deleteAccountPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || 'Failed to delete account');
      } else {
        logout();
      }
    } catch (err: any) {
      setDeleteError(err?.message || 'Error deleting account');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in select-none">
      <div className="w-full max-w-lg bg-card/95 text-card-foreground rounded-3xl shadow-2xl border border-border/80 p-6 relative backdrop-blur-xl max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold tracking-tight mb-5 text-foreground flex items-center gap-2">
          Account Settings
        </h2>

        <div className="space-y-6">
          {/* Section 1: Change Username */}
          <div className="p-4 rounded-2xl bg-muted/30 border border-border/60">
            <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-foreground">
              <AtSign className="w-4 h-4 text-primary" />
              <span>Change Username</span>
            </div>
            <form onSubmit={handleChangeUsername} className="space-y-3">
              <div>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="new_username"
                  className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition"
                />
              </div>
              {usernameMsg && (
                <p className={`text-xs ${usernameMsg.error ? 'text-destructive' : 'text-emerald-500'}`}>
                  {usernameMsg.text}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={usernameLoading || newUsername.trim() === user.username}
                  className="px-4 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-xl shadow-xs hover:opacity-90 transition disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  {usernameLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  Save Username
                </button>
              </div>
            </form>
          </div>

          {/* Section 2: Change Password */}
          <div className="p-4 rounded-2xl bg-muted/30 border border-border/60">
            <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-foreground">
              <KeyRound className="w-4 h-4 text-primary" />
              <span>Change Password</span>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Current Password</label>
                <div className="relative flex items-center">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    tabIndex={-1}
                    aria-label={showCurrentPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 p-1 rounded-lg text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    {showCurrentPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">New Password</label>
                  <div className="relative flex items-center">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      tabIndex={-1}
                      aria-label={showNewPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 p-1 rounded-lg text-muted-foreground hover:text-foreground transition cursor-pointer"
                    >
                      {showNewPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">Confirm New</label>
                  <div className="relative flex items-center">
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      tabIndex={-1}
                      aria-label={showConfirmPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 p-1 rounded-lg text-muted-foreground hover:text-foreground transition cursor-pointer"
                    >
                      {showConfirmPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {passwordMsg && (
                <p className={`text-xs ${passwordMsg.error ? 'text-destructive' : 'text-emerald-500'}`}>
                  {passwordMsg.text}
                </p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="px-4 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-xl shadow-xs hover:opacity-90 transition disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  {passwordLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  Update Password
                </button>
              </div>
            </form>
          </div>

          {/* Section 3: Danger Zone - Account Deletion */}
          <div className="p-4 rounded-2xl bg-destructive/5 border border-destructive/20">
            <div className="flex items-center gap-2 mb-2 text-sm font-semibold text-destructive">
              <AlertTriangle className="w-4 h-4" />
              <span>Danger Zone</span>
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Permanently delete your account, personal data, and conversation history. This action is irreversible.
            </p>

            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="px-4 py-1.5 text-xs font-semibold text-destructive border border-destructive/30 hover:bg-destructive hover:text-destructive-foreground rounded-xl transition cursor-pointer"
              >
                Delete Account...
              </button>
            ) : (
              <form onSubmit={handleDeleteAccount} className="space-y-3 pt-2">
                <p className="text-xs font-medium text-destructive">
                  Enter your current password to confirm account deletion:
                </p>
                <div className="relative flex items-center">
                  <input
                    type={showDeletePass ? 'text' : 'password'}
                    required
                    value={deleteAccountPass}
                    onChange={(e) => setDeleteAccountPass(e.target.value)}
                    placeholder="Your password"
                    className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-destructive/40 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-destructive/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeletePass(!showDeletePass)}
                    tabIndex={-1}
                    aria-label={showDeletePass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 p-1 rounded-lg text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    {showDeletePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {deleteError && (
                  <p className="text-xs text-destructive font-medium">{deleteError}</p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setDeleteAccountPass('');
                      setDeleteError('');
                    }}
                    className="px-3 py-1.5 text-xs rounded-xl hover:bg-muted text-muted-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleteLoading}
                    className="px-4 py-1.5 text-xs font-semibold bg-destructive text-destructive-foreground rounded-xl shadow-xs hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    {deleteLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                    Confirm Permanent Delete
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
