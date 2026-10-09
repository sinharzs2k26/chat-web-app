import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IConversation extends Document {
  participants: Types.ObjectId[];
  isGroup: boolean;
  name?: string;
  groupAvatar?: string;
  creatorId?: Types.ObjectId;
  adminIds: Types.ObjectId[];
  adminId?: Types.ObjectId; // backwards compatibility
  mutedBy: Types.ObjectId[];
  lastMessage?: {
    senderId: Types.ObjectId;
    content: string;
    mediaType: 'text' | 'image' | 'audio' | 'video' | 'file';
    createdAt: Date;
  };
  unreadCounts: Map<string, number>;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    isGroup: {
      type: Boolean,
      default: false,
    },
    name: {
      type: String,
      default: '',
      trim: true,
    },
    groupAvatar: {
      type: String,
      default: '',
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    adminIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    adminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    mutedBy: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    lastMessage: {
      senderId: { type: Schema.Types.ObjectId, ref: 'User' },
      content: { type: String, default: '' },
      mediaType: {
        type: String,
        enum: ['text', 'image', 'audio', 'video', 'file'],
        default: 'text',
      },
      createdAt: { type: Date, default: Date.now },
    },
    unreadCounts: {
      type: Map,
      of: Number,
      default: {},
    },
  },
  { timestamps: true }
);

ConversationSchema.index({ participants: 1 });
ConversationSchema.index({ updatedAt: -1 });

export const Conversation = mongoose.model<IConversation>('Conversation', ConversationSchema);

