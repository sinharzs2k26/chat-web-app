'use client';

import React from 'react';
import { X, Download } from 'lucide-react';

interface MediaViewerModalProps {
  isOpen: boolean;
  src: string;
  alt?: string;
  onClose: () => void;
}

export const MediaViewerModal: React.FC<MediaViewerModalProps> = ({
  isOpen,
  src,
  alt = 'Image preview',
  onClose,
}) => {
  if (!isOpen || !src) return null;

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = alt || 'image';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);
    } catch {
      window.open(src, '_blank');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-pop-in cursor-zoom-out select-none"
    >
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <button
          onClick={handleDownload}
          title="Download photo"
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer backdrop-blur-md"
        >
          <Download className="w-5 h-5" />
        </button>
        <button
          onClick={onClose}
          title="Close"
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer backdrop-blur-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-5xl max-h-[90vh] flex items-center justify-center cursor-default"
      >
        <img
          src={src}
          alt={alt}
          className="max-h-[85vh] max-w-[92vw] w-auto h-auto object-contain rounded-2xl shadow-2xl"
        />
      </div>
    </div>
  );
};
