/**
 * Conversation model — corresponds to solarshare-conversations table.
 */

export interface Conversation {
  conversationId: string;
  participants: string[];
  participant1: string; // for GSI
  participant2: string; // for GSI
  listingId?: string;
  subscriptionId?: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  hiddenBy?: string[]; // users who deleted this conversation on their side only
  createdAt: string;
}
