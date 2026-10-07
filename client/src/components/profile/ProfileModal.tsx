'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { uploadMediaFile } from '@/lib/supabase';
import { X, Camera, Loader2, Check } from 'lucide-react';
import { API_URL } from '@/lib/config';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, token, updateUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!isOpen || !user) return null;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setStatusMsg('Uploading image to Supabase...');
    const res = await uploadMediaFile(file, 'avatars');
    setIsUploading(false);

    if (res.error) {
      setStatusMsg(`Upload failed: ${res.error}`);
    } else {
      setAvatarUrl(res.publicUrl);
      setStatusMsg('Avatar updated! Click Save to apply.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg('');

    try {
      const res = await fetch(`${API_URL}/api/users/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName, bio, avatarUrl }),
      });

      const data = await res.json();
      if (res.ok && data.user) {
        updateUser(data.user);
        setStatusMsg('Profile saved successfully');
        setTimeout(() => onClose(), 800);
      } else {
        setStatusMsg(data.error || 'Failed to update profile');
      }
    } catch (err: any) {
      setStatusMsg(err.message || 'Error updating profile');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-pop-in select-none">
      <div className="w-full max-w-md bg-card/95 text-card-foreground rounded-3xl shadow-2xl border border-border/80 p-6 relative backdrop-blur-xl">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold tracking-tight mb-4 text-foreground">Edit Profile</h2>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar Profile */}
          <div className="flex flex-col items-center justify-center gap-2 pt-2">
            <div className="relative group w-24 h-24 rounded-full overflow-hidden border-2 border-primary/30 bg-muted flex items-center justify-center shadow-md">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-3xl font-bold text-primary uppercase">
                  {displayName?.charAt(0) || user.username.charAt(0)}
                </span>
              )}

              <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition-all duration-150 text-white text-[11px] gap-1">
                <Camera className="w-6 h-6" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
            </div>
            {isUploading && (
              <span className="text-xs text-primary flex items-center gap-1.5 animate-pulse">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading to Supabase...
              </span>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 ml-1">
              Display Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 text-sm transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 ml-1">
              Bio / About
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell others what you are up to..."
              className="w-full px-3.5 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 text-sm transition resize-none"
            />
          </div>

          {statusMsg && (
            <p className="text-xs font-medium text-center text-primary py-1">{statusMsg}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-muted transition cursor-pointer text-muted-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded-xl shadow-md shadow-primary/20 hover:opacity-90 active:scale-95 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
