import { create } from 'zustand';
import type { SourceLink, ToolCallRecord, Usage } from '../api/types';
import { loadSession, newId, saveSession } from '../utils/storage';
import type { UsageRecord } from '../utils/cost';

export type TraceState = 'active' | 'done' | 'error';

/** One real step of the request, shown in the live activity trace. */
export interface TraceStep {
  id: string;
  label: string;
  detail?: string;
  state: TraceState;
  startedAt: number;
  endedAt?: number;
}

export interface MessageAttachment {
  id: string;
  name: string;
  size: number;
  text: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  model?: string;
  usage?: Usage | null;
  cost?: number | null;
  generationId?: string | null;
  pending?: boolean;
  stopped?: boolean;
  error?: string | null;
  /** Thought process streamed by reasoning models. */
  reasoning?: string;
  trace?: TraceStep[];
  tools?: ToolCallRecord[];
  sources?: SourceLink[];
  attachments?: MessageAttachment[];
  finishedAt?: number;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  systemPrompt: string;
  messages: Message[];
}

export interface StreamingState {
  conversationId: string;
  messageId: string;
}

export interface ChatState {
  conversations: Conversation[];
  activeId: string | null;
  streaming: StreamingState | null;
  createConversation: (options?: { activate?: boolean }) => string;
  selectConversation: (id: string) => void;
  renameConversation: (id: string, title: string) => void;
  deleteConversation: (id: string) => void;
  setSystemPrompt: (id: string, prompt: string) => void;
  addMessage: (conversationId: string, message: Message) => void;
  patchMessage: (conversationId: string, messageId: string, patch: Partial<Message>) => void;
  appendDelta: (conversationId: string, messageId: string, delta: string) => void;
  appendReasoning: (conversationId: string, messageId: string, delta: string) => void;
  truncateAfter: (conversationId: string, messageId: string) => void;
  deleteMessage: (conversationId: string, messageId: string) => void;
  setStreaming: (streaming: StreamingState | null) => void;
  reset: () => void;
}

const STORAGE_KEY = 'orchat.chats';

interface PersistedChats {
  conversations: Conversation[];
  activeId: string | null;
}

function blankConversation(): Conversation {
  const now = Date.now();
  return {
    id: newId('chat'),
    title: 'New chat',
    createdAt: now,
    updatedAt: now,
    systemPrompt: '',
    messages: [],
  };
}

function hydrate(): { conversations: Conversation[]; activeId: string | null } {
  const stored = loadSession<PersistedChats>(STORAGE_KEY, { conversations: [], activeId: null });
  const conversations = (stored.conversations ?? [])
    .filter((conversation) => conversation && typeof conversation.id === 'string')
    .map((conversation) => ({
      ...conversation,
      messages: (conversation.messages ?? []).map((message) => ({
        ...message,
        pending: false,
      })),
    }));
  const activeId =
    stored.activeId && conversations.some((conversation) => conversation.id === stored.activeId)
      ? stored.activeId
      : (conversations[0]?.id ?? null);
  return { conversations, activeId };
}

const initial = hydrate();

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: initial.conversations.length > 0 ? initial.conversations : [blankConversation()],
  activeId: initial.activeId ?? initial.conversations[0]?.id ?? null,
  streaming: null,

  createConversation: (options = {}) => {
    const conversation = blankConversation();
    set((state) => {
      const conversations = [...state.conversations, conversation];
      return {
        conversations,
        activeId: options.activate === false ? state.activeId : conversation.id,
      };
    });
    return conversation.id;
  },

  selectConversation: (id) => {
    if (get().conversations.some((conversation) => conversation.id === id)) {
      set({ activeId: id });
    }
  },

  renameConversation: (id, title) => {
    const clean = title.trim().slice(0, 80);
    if (!clean) return;
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === id
          ? { ...conversation, title: clean, updatedAt: Date.now() }
          : conversation,
      ),
    }));
  },

  deleteConversation: (id) => {
    set((state) => {
      const conversations = state.conversations.filter((conversation) => conversation.id !== id);
      const next = conversations.length > 0 ? conversations : [blankConversation()];
      const activeId =
        state.activeId === id
          ? (next[Math.max(0, state.conversations.findIndex((c) => c.id === id) - 1)]?.id ?? next[0].id)
          : state.activeId;
      return {
        conversations: next,
        activeId,
        streaming: state.streaming?.conversationId === id ? null : state.streaming,
      };
    });
  },

  setSystemPrompt: (id, prompt) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === id
          ? { ...conversation, systemPrompt: prompt, updatedAt: Date.now() }
          : conversation,
      ),
    }));
  },

  addMessage: (conversationId, message) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: [...conversation.messages, message],
              updatedAt: Date.now(),
              title:
                conversation.title === 'New chat' && message.role === 'user' && message.content
                  ? message.content.replace(/\s+/g, ' ').trim().slice(0, 48) || 'New chat'
                  : conversation.title,
            }
          : conversation,
      ),
    }));
  },

  patchMessage: (conversationId, messageId, patch) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              updatedAt: Date.now(),
              messages: conversation.messages.map((message) =>
                message.id === messageId ? { ...message, ...patch } : message,
              ),
            }
          : conversation,
      ),
    }));
  },

  appendDelta: (conversationId, messageId, delta) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: conversation.messages.map((message) =>
                message.id === messageId
                  ? { ...message, content: message.content + delta }
                  : message,
              ),
            }
          : conversation,
      ),
    }));
  },

  appendReasoning: (conversationId, messageId, delta) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: conversation.messages.map((message) =>
                message.id === messageId
                  ? { ...message, reasoning: (message.reasoning ?? '') + delta }
                  : message,
              ),
            }
          : conversation,
      ),
    }));
  },

  truncateAfter: (conversationId, messageId) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) => {
        if (conversation.id !== conversationId) return conversation;
        const index = conversation.messages.findIndex((message) => message.id === messageId);
        if (index === -1) return conversation;
        return { ...conversation, messages: conversation.messages.slice(0, index + 1) };
      }),
    }));
  },

  deleteMessage: (conversationId, messageId) => {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: conversation.messages.filter((message) => message.id !== messageId),
            }
          : conversation,
      ),
    }));
  },

  setStreaming: (streaming) => set({ streaming }),

  reset: () => {
    const conversation = blankConversation();
    set({ conversations: [conversation], activeId: conversation.id, streaming: null });
  },
}));

let saveTimer: ReturnType<typeof setTimeout> | null = null;

useChatStore.subscribe((state) => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveSession(STORAGE_KEY, {
      conversations: state.conversations,
      activeId: state.activeId,
    } satisfies PersistedChats);
  }, 400);
});

export function activeConversation(state: ChatState): Conversation | null {
  return state.conversations.find((conversation) => conversation.id === state.activeId) ?? null;
}

/** Every assistant message that carries usage or cost, across the session. */
export function collectUsageRecords(conversations: Conversation[]): UsageRecord[] {
  const records: UsageRecord[] = [];
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      if (message.role !== 'assistant') continue;
      if (!message.usage && (message.cost === null || message.cost === undefined)) continue;
      records.push({ model: message.model ?? 'unknown', usage: message.usage, cost: message.cost });
    }
  }
  return records;
}
