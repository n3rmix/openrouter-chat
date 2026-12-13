import { useMemo, useState } from 'react';
import { collectUsageRecords, useChatStore } from '../store/chatStore';
import { useModelsStore } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import { sumUsage } from '../utils/cost';
import { formatUSD } from '../utils/pricing';
import { toast } from '../store/toastStore';
import {
  ChartIcon,
  CheckIcon,
  KeyIcon,
  PencilIcon,
  PlusIcon,
  SettingsIcon,
  SparkIcon,
  TrashIcon,
  XIcon,
} from './Icons';

interface SidebarProps {
  onCloseMobile: () => void;
  onOpenUsage: () => void;
  onOpenSettings: () => void;
  onDisconnect: () => void;
  mobile?: boolean;
}

export function Sidebar({
  onCloseMobile,
  onOpenUsage,
  onOpenSettings,
  onDisconnect,
  mobile = false,
}: SidebarProps) {
  const conversations = useChatStore((state) => state.conversations);
  const activeId = useChatStore((state) => state.activeId);
  const createConversation = useChatStore((state) => state.createConversation);
  const selectConversation = useChatStore((state) => state.selectConversation);
  const renameConversation = useChatStore((state) => state.renameConversation);
  const deleteConversation = useChatStore((state) => state.deleteConversation);
  const modelId = useSettingsStore((state) => state.modelId);
  const models = useModelsStore((state) => state.models);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const sessionTotal = useMemo(
    () => sumUsage(collectUsageRecords(conversations)).cost,
    [conversations],
  );
  const costByChat = useMemo(() => {
    const map = new Map<string, number>();
    for (const conversation of conversations) {
      map.set(conversation.id, sumUsage(collectUsageRecords([conversation])).cost);
    }
    return map;
  }, [conversations]);
  const modelName = models.find((model) => model.id === modelId)?.name ?? 'No model';

  function startRename(id: string, title: string) {
    setEditingId(id);
    setDraft(title);
  }

  function commitRename() {
    if (editingId) renameConversation(editingId, draft);
    setEditingId(null);
  }

  return (
    <nav className="flex h-full min-h-0 flex-col bg-surface" aria-label="Conversations">
      <div className="flex items-center gap-2 p-3">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-brand-ink">
          <SparkIcon width={17} height={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">OpenRouter Chat</p>
          <p className="truncate text-[11px] text-muted" title={modelId ?? undefined}>
            {modelName}
          </p>
        </div>
        {mobile ? (
          <button type="button" className="btn btn-ghost p-1.5" onClick={onCloseMobile} aria-label="Close menu">
            <XIcon width={16} height={16} />
          </button>
        ) : null}
      </div>

      <div className="px-3 pb-2">
        <button
          type="button"
          className="btn btn-outline w-full"
          onClick={() => {
            createConversation();
            onCloseMobile();
          }}
        >
          <PlusIcon width={16} height={16} /> New chat
        </button>
      </div>

      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {conversations.map((conversation) => {
          const active = conversation.id === activeId;
          const editing = conversation.id === editingId;
          return (
            <li key={conversation.id}>
              <div
                className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 ${
                  active ? 'bg-brand-soft' : 'hover:bg-raised'
                }`}
              >
                {editing ? (
                  <div className="flex w-full items-center gap-1">
                    <input
                      className="input py-1 text-xs"
                      value={draft}
                      autoFocus
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename();
                        if (event.key === 'Escape') setEditingId(null);
                      }}
                      onBlur={commitRename}
                      aria-label="Conversation title"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost p-1"
                      onClick={commitRename}
                      aria-label="Save title"
                    >
                      <CheckIcon width={14} height={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm"
                      onClick={() => {
                        selectConversation(conversation.id);
                        onCloseMobile();
                      }}
                      onDoubleClick={() => startRename(conversation.id, conversation.title)}
                      aria-current={active ? 'page' : undefined}
                      title={conversation.title}
                    >
                      {conversation.title}
                      <span className="block text-[11px] text-muted">
                        {conversation.messages.length} message
                        {conversation.messages.length === 1 ? '' : 's'} ·{' '}
                        <span className="tabular-nums">{formatUSD(costByChat.get(conversation.id) ?? 0)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost p-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                      onClick={() => startRename(conversation.id, conversation.title)}
                      aria-label={`Rename ${conversation.title}`}
                    >
                      <PencilIcon width={13} height={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost p-1 text-danger opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                      onClick={() => {
                        deleteConversation(conversation.id);
                        toast('info', 'Conversation deleted.');
                      }}
                      aria-label={`Delete ${conversation.title}`}
                    >
                      <TrashIcon width={13} height={13} />
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="border-t border-line p-2">
        <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-muted">
          <span>Session spend</span>
          <span className="font-semibold tabular-nums text-ink">{formatUSD(sessionTotal)}</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="btn btn-ghost justify-start text-xs" onClick={onOpenUsage}>
            <ChartIcon width={15} height={15} /> Usage
          </button>
          <button type="button" className="btn btn-ghost justify-start text-xs" onClick={onOpenSettings}>
            <SettingsIcon width={15} height={15} /> Settings
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ghost mt-1 w-full justify-start text-xs text-danger"
          onClick={onDisconnect}
        >
          <KeyIcon width={15} height={15} /> Disconnect / clear key
        </button>
      </div>
    </nav>
  );
}
