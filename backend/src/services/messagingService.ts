import { randomUUID as uuidv4 } from 'node:crypto';
import { conversationRepository } from '../repositories/conversationRepository';
import { messageRepository } from '../repositories/messageRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { userRepository } from '../repositories/userRepository';
import { solarRepository } from '../repositories/solarRepository';
import { Conversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors';

export class MessagingService {
  /**
   * Get or create a conversation between two users (idempotent).
   */
  async getOrCreateConversation(
    userId: string,
    otherUserId: string,
    listingId?: string,
    subscriptionId?: string
  ): Promise<Conversation> {
    if (userId === otherUserId) {
      throw new ValidationError('You cannot start a conversation with yourself');
    }

    // Check if conversation already exists (either direction)
    const existing = await conversationRepository.findByUser(userId);
    const found = existing.find(
      (c) =>
        (c.participant1 === userId && c.participant2 === otherUserId) ||
        (c.participant1 === otherUserId && c.participant2 === userId)
    );
    if (found) {
      // Re-open the thread for this user if they had deleted it
      if (found.hiddenBy?.includes(userId)) {
        await conversationRepository.removeHiddenUser(found.conversationId, userId);
        found.hiddenBy = found.hiddenBy.filter((id) => id !== userId);
      }
      return found;
    }

    const conversationId = `conv_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const conversation: Conversation = {
      conversationId,
      participants: [userId, otherUserId],
      participant1: userId,
      participant2: otherUserId,
      listingId,
      subscriptionId,
      lastMessageAt: timestamp,
      lastMessagePreview: '',
      createdAt: timestamp,
    };

    return conversationRepository.create(conversation);
  }

  /**
   * Get a conversation by ID with participant authorization.
   */
  async getConversation(conversationId: string, userId: string): Promise<Conversation> {
    const conversation = await conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundError('Conversation', conversationId);
    }
    this.assertParticipant(conversation, userId);
    return conversation;
  }

  /**
   * List all conversations for the authenticated user.
   * Conversations the user deleted (hiddenBy) are excluded, and each
   * conversation is enriched with the other participant's profile and
   * the linked listing title.
   */
  async listConversations(userId: string): Promise<any[]> {
    const conversations = await conversationRepository.findByUser(userId);
    const visible = conversations.filter((c) => !c.hiddenBy?.includes(userId));

    return Promise.all(
      visible.map(async (c) => {
        const otherUserId = c.participants.find((p) => p !== userId);
        const [otherUser, listing] = await Promise.all([
          otherUserId ? userRepository.findById(otherUserId) : Promise.resolve(null),
          c.listingId ? solarRepository.findById(c.listingId) : Promise.resolve(null),
        ]);
        return {
          ...c,
          otherUser: otherUser
            ? {
                userId: otherUser.userId,
                name: otherUser.name,
                profileImage: otherUser.profileImage,
                role: otherUser.role,
              }
            : undefined,
          listingTitle: listing?.title,
        };
      })
    );
  }

  /**
   * Delete a conversation for the current user only.
   * The other participant still sees it. It reappears for this user
   * when the other participant sends a new message.
   */
  async hideConversation(conversationId: string, userId: string): Promise<void> {
    const conversation = await conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundError('Conversation', conversationId);
    }
    this.assertParticipant(conversation, userId);
    await conversationRepository.addHiddenUser(conversationId, userId);
  }

  /**
   * Send a message in a conversation. Sender must be a participant.
   */
  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string
  ): Promise<Message> {
    if (!content || content.trim().length === 0) {
      throw new ValidationError('Message content cannot be empty');
    }
    if (content.length > 2000) {
      throw new ValidationError('Message cannot exceed 2000 characters');
    }

    const conversation = await conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundError('Conversation', conversationId);
    }
    this.assertParticipant(conversation, senderId);

    const timestamp = new Date().toISOString();
    const messageId = `${timestamp}#${uuidv4()}`;

    const message: Message = {
      conversationId,
      messageId,
      senderId,
      content: content.trim(),
      createdAt: timestamp,
    };

    await messageRepository.create(message);

    // Update conversation preview
    const preview = content.length > 80 ? content.substring(0, 80) + '…' : content;
    await conversationRepository.updateLastMessage(conversationId, preview, timestamp);

    // Sending a message re-opens the thread for both sides even if deleted
    await conversationRepository.removeHiddenUser(conversationId, senderId);
    const recipientId = conversation.participants.find((p) => p !== senderId);
    if (recipientId) {
      await conversationRepository.removeHiddenUser(conversationId, recipientId);
      try {
        await notificationRepository.create({
          userId: recipientId,
          type: 'NEW_MESSAGE',
          title: 'New Message',
          message: preview,
          data: { conversationId, senderId },
        });
      } catch {
        // Non-critical
      }
    }

    return message;
  }

  /**
   * Get messages for a conversation. Caller must be a participant.
   */
  async getMessages(
    conversationId: string,
    userId: string,
    limit = 100
  ): Promise<Message[]> {
    const conversation = await conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundError('Conversation', conversationId);
    }
    this.assertParticipant(conversation, userId);
    return messageRepository.findByConversationId(conversationId, limit);
  }

  /**
   * Assert that userId is a participant in the conversation.
   */
  private assertParticipant(conversation: Conversation, userId: string): void {
    if (!conversation.participants.includes(userId)) {
      throw new ForbiddenError('You are not a participant in this conversation');
    }
  }
}

export const messagingService = new MessagingService();
