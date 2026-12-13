import { useMemo, useRef } from 'react';
import { activeConversation, collectUsageRecords, useChatStore } from '../store/chatStore';
import { useModelsStore } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import { toast } from '../store/toastStore';
import { sumUsage } from '../utils/cost';
import { formatUSD } from '../utils/pricing';
import {
  conversationToJson,
  conversationToMarkdown,
  conversationToObsidian,
  conversationsToObsidian,
  downloadText,
  openInObsidian,
  safeFilename,
  safeNoteName,
} from '../utils/export';
import {
  ChartIcon,
  ChevronDownIcon,
  CpuIcon,
  DownloadIcon,
  MenuIcon,
  MoonIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
} from './Icons';

interface HeaderProps {
  onOpenMenu: () => void;
  onOpenPicker: () => void;
  onOpenUsage: () => void;
  onOpenSettings: () => void;
}

export function Header({ onOpenMenu, onOpenPicker, onOpenUsage, onOpenSettings }: HeaderProps) {
  const conversation = useChatStore((state) => activeConversation(state));
  const conversations = useChatStore((state) => state.conversations);
  const modelId = useSettingsStore((state) => state.modelId);
  const setModel = useSettingsStore((state) => state.setModel);
  const pinned = useSettingsStore((state) => state.pinned);
  const theme = useSettingsStore((state) => state.theme);
  const toggleTheme = useSettingsStore((state) => state.toggleTheme);
  const models = useModelsStore((state) => state.models);
  const modelsStatus = useModelsStore((state) => state.status);
  const exportRef = useRef<HTMLDetailsElement>(null);

  const modelName = models.find((model) => model.id === modelId)?.name ?? 'Choose model';
  const pinnedModels = pinned
    .map((id) => models.find((model) => model.id === id))
    .filter((model): model is NonNullable<typeof model> => Boolean(model));
  const otherModels = models.filter((model) => !pinned.includes(model.id));
  const knownModel = models.some((model) => model.id === modelId);
  const cost = useMemo(() => sumUsage(collectUsageRecords(conversations)).cost, [conversations]);
  const chatCost = useMemo(
    () => (conversation ? sumUsage(collectUsageRecords([conversation])).cost : 0),
    [conversation],
  );
  const userMessages = conversation?.messages.filter((message) => message.role === 'user').length ?? 0;

  function closeExportMenu() {
    exportRef.current?.removeAttribute('open');
  }

  function exportJson() {
    if (!conversation) return;
    const text = conversationToJson(conversation, {
      exportedAt: new Date().toISOString(),
      sessionCost: cost,
    });
    downloadText(`${safeFilename(conversation.title)}.json`, text, 'application/json');
    toast('success', 'Conversation exported as JSON.');
    closeExportMenu();
  }

  function exportMarkdown() {
    if (!conversation) return;
    downloadText(
      `${safeFilename(conversation.title)}.md`,
      conversationToMarkdown(conversation),
      'text/markdown',
    );
    toast('success', 'Conversation exported as Markdown.');
    closeExportMenu();
  }

  async function copyMarkdown() {
    if (!conversation) return;
    try {
      await navigator.clipboard.writeText(conversationToMarkdown(conversation));
      toast('success', 'Markdown copied to the clipboard.');
    } catch {
      toast('error', 'The clipboard is not available in this browser.');
    }
    closeExportMenu();
  }

  async function openObsidianNote() {
    if (!conversation) return;
    const name = safeNoteName(conversation.title);
    const text = conversationToObsidian(conversation, { sessionCost: cost });
    const result = await openInObsidian(name, text);
    if (result === 'too-long') {
      downloadText(`${name}.md`, text, 'text/markdown');
      toast('info', 'The note is too long for an Obsidian link, so it was downloaded instead.');
    } else if (result === 'clipboard') {
      toast('success', 'Note sent to Obsidian. Its body came from the clipboard.');
    } else {
      toast('success', 'Note opened in Obsidian.');
    }
    closeExportMenu();
  }

  function downloadObsidianNote() {
    if (!conversation) return;
    const text = conversationToObsidian(conversation, { sessionCost: cost });
    downloadText(`${safeNoteName(conversation.title)}.md`, text, 'text/markdown');
    toast('success', 'Obsidian note downloaded. Drop it into your vault.');
    closeExportMenu();
  }

  function exportAllObsidian() {
    if (conversations.length === 0) {
      toast('info', 'There are no chats to export.');
      closeExportMenu();
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const text = conversationsToObsidian(conversations, { sessionCost: cost });
    downloadText(`openrouter-chats-${stamp}.md`, text, 'text/markdown');
    toast(
      'success',
      `${conversations.length} chat${conversations.length === 1 ? '' : 's'} exported for Obsidian.`,
    );
    closeExportMenu();
  }

  return (
    <header className="flex items-center gap-1.5 border-b border-line bg-surface px-2 py-2 sm:gap-2 sm:px-4">
      <button
        type="button"
        className="btn btn-ghost p-1.5 md:hidden"
        onClick={onOpenMenu}
        aria-label="Open conversation menu"
      >
        <MenuIcon />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" title={conversation?.title}>
          {conversation?.title ?? 'OpenRouter Chat'}
        </p>
        <p className="truncate text-[11px] text-muted">
          {userMessages} turn{userMessages === 1 ? '' : 's'} ·{' '}
          <span className="tabular-nums" title="Cost of this chat">
            {formatUSD(chatCost)}
          </span>{' '}
          in this chat
        </p>
      </div>

      {models.length > 0 ? (
        <div className="flex min-w-0 items-center">
          <label htmlFor="model-select" className="sr-only">
            Model
          </label>
          <select
            id="model-select"
            className="input max-w-[9rem] truncate py-1.5 pl-2 text-xs sm:max-w-[15rem]"
            value={modelId ?? ''}
            onChange={(event) => setModel(event.target.value)}
            title={`Current model: ${modelId ?? 'none'}`}
          >
            {!knownModel ? <option value={modelId ?? ''}>{modelName}</option> : null}
            {pinnedModels.length > 0 ? (
              <optgroup label="Pinned">
                {pinnedModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label={pinnedModels.length > 0 ? 'All models' : 'Models'}>
              {otherModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            className="btn btn-ghost p-1.5"
            onClick={onOpenPicker}
            aria-label="Search and filter all models"
            title="Search and filter all models (Ctrl/⌘+K)"
          >
            <SearchIcon width={15} height={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-outline max-w-[10rem] min-w-0 gap-1 px-2"
          onClick={onOpenPicker}
          title="Choose a model (Ctrl/⌘+K)"
        >
          <CpuIcon width={15} height={15} />
          <span className="truncate text-xs">
            {modelsStatus === 'loading' ? 'Loading models…' : modelName}
          </span>
          <ChevronDownIcon width={13} height={13} />
        </button>
      )}

      <button
        type="button"
        className="badge hidden shrink-0 gap-1 px-2 py-1.5 text-xs hover:bg-raised sm:inline-flex"
        onClick={onOpenUsage}
        title="Session cost — open Usage & Credits"
      >
        <ChartIcon width={13} height={13} />
        <span className="tabular-nums">{formatUSD(cost)}</span>
      </button>

      <button
        type="button"
        className="btn btn-ghost hidden p-1.5 sm:inline-flex"
        onClick={onOpenUsage}
        aria-label="Open usage and credits"
      >
        <ChartIcon width={17} height={17} />
      </button>

      <details ref={exportRef} className="relative">
        <summary
          className="btn btn-ghost list-none p-1.5 [&::-webkit-details-marker]:hidden"
          aria-label="Export conversation"
          title="Export conversation"
        >
          <DownloadIcon width={17} height={17} />
        </summary>
        <div className="card absolute right-0 z-30 mt-1 w-60 p-1 shadow-xl">
          <button type="button" className="btn btn-ghost w-full justify-start text-xs" onClick={exportJson}>
            Export as JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost w-full justify-start text-xs"
            onClick={exportMarkdown}
          >
            Export as Markdown
          </button>
          <button
            type="button"
            className="btn btn-ghost w-full justify-start text-xs"
            onClick={() => void openObsidianNote()}
          >
            Open note in Obsidian
          </button>
          <button
            type="button"
            className="btn btn-ghost w-full justify-start text-xs"
            onClick={downloadObsidianNote}
          >
            Download note for Obsidian
          </button>
          <button
            type="button"
            className="btn btn-ghost w-full justify-start text-xs"
            onClick={() => void copyMarkdown()}
          >
            Copy as Markdown
          </button>
          <div className="my-1 border-t border-line" />
          <button
            type="button"
            className="btn btn-ghost w-full justify-start text-xs"
            onClick={exportAllObsidian}
          >
            Export all chats for Obsidian
          </button>
          <p className="px-2 py-1 text-[10px] leading-snug text-muted">
            Obsidian needs to be installed on this computer. The note body goes to the clipboard,
            so Obsidian can carry notes of any size.
          </p>
        </div>
      </details>

      <button
        type="button"
        className="btn btn-ghost p-1.5"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      >
        {theme === 'dark' ? <SunIcon width={17} height={17} /> : <MoonIcon width={17} height={17} />}
      </button>

      <button
        type="button"
        className="btn btn-ghost p-1.5"
        onClick={onOpenSettings}
        aria-label="Open settings"
        title="Settings"
      >
        <SettingsIcon width={17} height={17} />
      </button>
    </header>
  );
}
