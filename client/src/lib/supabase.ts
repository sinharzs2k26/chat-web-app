import { API_URL } from './config';

export const uploadMediaFile = async (
  file: File,
  folder: 'avatars' | 'attachments' = 'attachments'
): Promise<{ publicUrl: string; error: string | null; fileName?: string; fileSize?: number }> => {
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('chat_token') : null;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);

    const res = await fetch(`${API_URL}/api/upload`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) {
      return { publicUrl: '', error: data.error || 'Upload failed' };
    }

    return {
      publicUrl: data.publicUrl,
      fileName: data.fileName,
      fileSize: data.fileSize,
      error: null,
    };
  } catch (err: any) {
    console.error('Upload error:', err);
    return { publicUrl: '', error: err?.message || 'Upload failed' };
  }
};
