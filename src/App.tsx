import { useEffect, useState } from 'react';
import { ChatView } from './components/ChatView';
import { Composer } from './components/Composer';
import { Header } from './components/Header';
import { KeyGate } from './components/KeyGate';
import { ModelPicker } from './components/ModelPicker';
import { SettingsPanel } from './components/SettingsPanel';
import { Sidebar } from './components/Sidebar';
import { Toasts } from './components/Toasts';
import { UsageDashboard } from './components/UsageDashboard';
import { AlertIcon, RefreshIcon } from './components/Icons';
import { stopGeneration } from './store/chatActions';
import { useChatStore } from './store/chatStore';
import { clearSessionData, hasKey } from './store/keyVault';
import { useModelsStore } from './store/modelsStore';
import { applyTheme, useSettingsStore } from './store/settingsStore';
import { useToastStore, toast } from './store/toastStore';
import { useUsageStore } from './store/usageStore';

type Panel = 'none' | 'usage' | 'settings';

export default function App() {
  const theme = useSettingsStore((state) => state.theme);
  const modelId = useSettingsStore((state) => state.modelId);
  const setModel = useSettingsStore((state) => state.setModel);
  const models = useModelsStore((state) => state.models);
  const modelsStatus = useModelsStore((state) => state.status);
  const modelsError = useModelsStore((state) => state.error);
  const loadModels = useModelsStore((state) => state.load);

  const [authed, setAuthed] = useState(() => hasKey());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!authed) return;
    void loadModels();
    void useUsageStore.getState().refresh();
  }, [authed, loadModels]);

  // Pick a usable default model once the catalogue is loaded.
  useEffect(() => {
    if (modelsStatus !== 'ready' || models.length === 0) return;
    if (modelId && models.some((model) => model.id === modelId)) return;
    const preferred = models.find((model) => model.id.endsWith(':free')) ?? models[0];
    setModel(preferred.id);
  }, [models, modelsStatus, modelId, setModel]);

  useEffect(() => {
    if (!authed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPickerOpen(true);
      }
      if (event.key === 'Escape') {
        setPanel('none');
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authed]);

  function disconnect() {
    stopGeneration();
    clearSessionData();
    useChatStore.getState().reset();
    useUsageStore.getState().reset();
    useModelsStore.getState().reset();
    useSettingsStore.getState().reset();
    useToastStore.getState().clear();
    setPanel('none');
    setSidebarOpen(false);
    setPickerOpen(false);
    setAuthed(false);
    toast('info', 'Key cleared. Chats, settings and cost records were removed from this tab.');
  }

  if (!authed) {
    return (
      <>
        <KeyGate onUnlocked={() => setAuthed(true)} />
        <Toasts />
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="hidden w-72 shrink-0 border-r border-line md:block">
        <Sidebar
          onCloseMobile={() => setSidebarOpen(false)}
          onOpenUsage={() => setPanel('usage')}
          onOpenSettings={() => setPanel('settings')}
          onDisconnect={disconnect}
        />
      </div>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          />
          <div className="relative z-10 h-full w-72 max-w-[85%] border-r border-line shadow-2xl">
            <Sidebar
              mobile
              onCloseMobile={() => setSidebarOpen(false)}
              onOpenUsage={() => {
                setPanel('usage');
                setSidebarOpen(false);
              }}
              onOpenSettings={() => {
                setPanel('settings');
                setSidebarOpen(false);
              }}
              onDisconnect={disconnect}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onOpenMenu={() => setSidebarOpen(true)}
          onOpenPicker={() => setPickerOpen(true)}
          onOpenUsage={() => setPanel('usage')}
          onOpenSettings={() => setPanel('settings')}
        />

        {modelsStatus === 'error' ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 border-b border-danger/30 bg-danger/5 px-3 py-2 text-xs sm:px-4"
          >
            <span className="flex items-center gap-1 font-semibold text-danger">
              <AlertIcon width={14} height={14} /> Models could not load
            </span>
            <span className="text-muted">{modelsError}</span>
            <button
              type="button"
              className="btn btn-outline ml-auto px-2 py-1 text-xs"
              onClick={() => void loadModels({ force: true })}
            >
              <RefreshIcon width={13} height={13} /> Retry
            </button>
          </div>
        ) : null}

        <ChatView />
        <Composer />
      </div>

      {panel !== 'none' ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-30 bg-black/30 lg:hidden"
            onClick={() => setPanel('none')}
            aria-label="Close panel"
          />
          <aside
            className="fixed inset-y-0 right-0 z-40 w-full max-w-md border-l border-line bg-surface shadow-2xl lg:static lg:z-auto lg:w-[380px] lg:max-w-none lg:shrink-0 lg:shadow-none"
            aria-label={panel === 'usage' ? 'Usage and credits' : 'Settings'}
          >
            {panel === 'usage' ? (
              <UsageDashboard onClose={() => setPanel('none')} />
            ) : (
              <SettingsPanel onClose={() => setPanel('none')} onDisconnect={disconnect} />
            )}
          </aside>
        </>
      ) : null}

      <ModelPicker open={pickerOpen} onClose={() => setPickerOpen(false)} />
      <Toasts />
    </div>
  );
}
