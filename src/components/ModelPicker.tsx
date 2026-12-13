import { useMemo, useState } from 'react';
import type { Model } from '../api/types';
import { findModel, useModelsStore } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import { formatContextLength, formatTokens } from '../utils/format';
import { formatPerMillion, isFreeModel, modelPromptPerMillion } from '../utils/pricing';
import { Modal } from './Modal';
import {
  CheckIcon,
  ImageIcon,
  PinIcon,
  RefreshIcon,
  SearchIcon,
  SparkIcon,
  XIcon,
} from './Icons';

interface ModelPickerProps {
  open: boolean;
  onClose: () => void;
}

type SortKey = 'name' | 'price' | 'context';

function providerOf(model: Model): string {
  // Variant aliases look like "~anthropic/claude-latest"; group them with the provider.
  return model.id.replace(/^~/, '').split('/')[0] ?? 'other';
}

function supportsImages(model: Model): boolean {
  return model.architecture?.input_modalities?.includes('image') ?? false;
}

function ModelRow({
  model,
  selected,
  pinned,
  onSelect,
  onPin,
}: {
  model: Model;
  selected: boolean;
  pinned: boolean;
  onSelect: () => void;
  onPin: () => void;
}) {
  const free = isFreeModel(model);
  return (
    <li>
      <div
        className={`flex items-start gap-2 rounded-lg border p-2.5 ${
          selected ? 'border-brand bg-brand-soft' : 'border-transparent hover:bg-raised'
        }`}
      >
        <button
          type="button"
          onClick={onSelect}
          className="min-w-0 flex-1 text-left"
          aria-pressed={selected}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{model.name}</span>
            {free ? <span className="chip bg-ok/15 text-ok">Free</span> : null}
            {supportsImages(model) ? (
              <span className="chip border border-line text-muted" title="Accepts image input">
                <ImageIcon width={11} height={11} /> image
              </span>
            ) : null}
            {selected ? (
              <span className="chip text-brand">
                <CheckIcon width={12} height={12} /> selected
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{model.id}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
            <span>{formatContextLength(model.context_length)}</span>
            <span>in {formatPerMillion(model.pricing?.prompt)}</span>
            <span>out {formatPerMillion(model.pricing?.completion)}</span>
            <span className="hidden sm:inline">{providerOf(model)}</span>
          </div>
        </button>
        <button
          type="button"
          className={`btn p-1.5 ${pinned ? 'text-brand' : 'text-muted hover:bg-surface'}`}
          onClick={onPin}
          aria-label={pinned ? `Unpin ${model.name}` : `Pin ${model.name}`}
          aria-pressed={pinned}
          title={pinned ? 'Unpin model' : 'Pin model (max 3)'}
        >
          <PinIcon width={15} height={15} />
        </button>
      </div>
    </li>
  );
}

export function ModelPicker({ open, onClose }: ModelPickerProps) {
  const models = useModelsStore((state) => state.models);
  const status = useModelsStore((state) => state.status);
  const loadError = useModelsStore((state) => state.error);
  const source = useModelsStore((state) => state.source);
  const load = useModelsStore((state) => state.load);
  const selectedId = useSettingsStore((state) => state.modelId);
  const setModel = useSettingsStore((state) => state.setModel);
  const pinned = useSettingsStore((state) => state.pinned);
  const togglePinned = useSettingsStore((state) => state.togglePinned);

  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [imagesOnly, setImagesOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [minContext, setMinContext] = useState('');
  const [provider, setProvider] = useState('all');
  const [sort, setSort] = useState<SortKey>('name');

  const providers = useMemo(() => {
    const set = new Set(models.map(providerOf));
    return [...set].sort();
  }, [models]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const priceLimit = maxPrice.trim() === '' ? null : Number(maxPrice);
    const contextLimit = minContext.trim() === '' ? null : Number(minContext);
    const list = models.filter((model) => {
      if (q && !model.name.toLowerCase().includes(q) && !model.id.toLowerCase().includes(q)) {
        return false;
      }
      if (freeOnly && !isFreeModel(model)) return false;
      if (imagesOnly && !supportsImages(model)) return false;
      if (provider !== 'all' && providerOf(model) !== provider) return false;
      if (
        priceLimit !== null &&
        Number.isFinite(priceLimit) &&
        (modelPromptPerMillion(model.pricing) ?? 0) > priceLimit
      ) {
        return false;
      }
      if (
        contextLimit !== null &&
        Number.isFinite(contextLimit) &&
        (model.context_length ?? 0) < contextLimit
      ) {
        return false;
      }
      return true;
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === 'price') {
        const pa = modelPromptPerMillion(a.pricing) ?? Number.POSITIVE_INFINITY;
        const pb = modelPromptPerMillion(b.pricing) ?? Number.POSITIVE_INFINITY;
        return pa - pb || a.name.localeCompare(b.name);
      }
      if (sort === 'context') {
        return (b.context_length ?? 0) - (a.context_length ?? 0) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [models, query, freeOnly, imagesOnly, maxPrice, minContext, provider, sort]);

  const pinnedModels = pinned
    .map((id) => findModel(models, id))
    .filter((model): model is Model => Boolean(model));
  const visible = filtered.slice(0, 250);
  const filtersActive =
    query !== '' || freeOnly || imagesOnly || maxPrice !== '' || minContext !== '' || provider !== 'all';

  function choose(model: Model) {
    setModel(model.id);
    onClose();
  }

  function resetFilters() {
    setQuery('');
    setFreeOnly(false);
    setImagesOnly(false);
    setMaxPrice('');
    setMinContext('');
    setProvider('all');
    setSort('name');
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Choose a model"
      description="Switch at any time, even in the middle of a conversation. Prices are USD per 1M tokens."
    >
      <div className="space-y-3 border-b border-line p-3">
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
            <SearchIcon width={16} height={16} />
          </span>
          <input
            className="input pl-9"
            placeholder="Search by name or ID…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search models"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={freeOnly}
              onChange={(event) => setFreeOnly(event.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--brand)]"
            />
            Free only
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={imagesOnly}
              onChange={(event) => setImagesOnly(event.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--brand)]"
            />
            Images
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Max $/1M</span>
            <input
              className="input w-20 px-2 py-1"
              inputMode="decimal"
              placeholder="any"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
              aria-label="Maximum input price in USD per 1M tokens"
            />
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Min context</span>
            <input
              className="input w-24 px-2 py-1"
              inputMode="numeric"
              placeholder="any"
              value={minContext}
              onChange={(event) => setMinContext(event.target.value)}
              aria-label="Minimum context length in tokens"
            />
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Provider</span>
            <select
              className="input py-1"
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
              aria-label="Filter by provider"
            >
              <option value="all">All</option>
              {providers.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Sort</span>
            <select
              className="input py-1"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              aria-label="Sort models"
            >
              <option value="name">Name</option>
              <option value="price">Price</option>
              <option value="context">Context</option>
            </select>
          </label>

          {filtersActive ? (
            <button type="button" className="btn btn-ghost ml-auto px-2 py-1" onClick={resetFilters}>
              <XIcon width={13} height={13} /> Clear
            </button>
          ) : null}
        </div>
      </div>

      <div className="max-h-[60vh] overflow-y-auto p-2">
        {status === 'loading' ? (
          <ul className="space-y-2 p-1" aria-label="Loading models">
            {[0, 1, 2, 3, 4].map((index) => (
              <li key={index} className="h-16 animate-pulse rounded-lg bg-raised" />
            ))}
          </ul>
        ) : status === 'error' ? (
          <div className="p-4 text-sm">
            <p className="font-semibold">Could not load models</p>
            <p className="mt-1 text-muted">{loadError}</p>
            <button type="button" className="btn btn-outline mt-3" onClick={() => void load({ force: true })}>
              <RefreshIcon width={15} height={15} /> Try again
            </button>
          </div>
        ) : models.length === 0 ? (
          <p className="p-4 text-sm text-muted">
            No models are available for this key. Check your provider settings on OpenRouter.
          </p>
        ) : (
          <>
            {pinnedModels.length > 0 && !filtersActive ? (
              <section className="mb-2">
                <h3 className="px-2 py-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Pinned
                </h3>
                <ul>
                  {pinnedModels.map((model) => (
                    <ModelRow
                      key={`pinned-${model.id}`}
                      model={model}
                      selected={selectedId === model.id}
                      pinned
                      onSelect={() => choose(model)}
                      onPin={() => togglePinned(model.id)}
                    />
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="flex items-center justify-between px-2 py-1 text-[11px] text-muted">
              <span>
                Showing {visible.length} of {filtered.length}
                {filtered.length !== models.length ? ` filtered (${models.length} total)` : ''}
              </span>
              <span className="flex items-center gap-1">
                <SparkIcon width={12} height={12} />
                {source === 'user' ? 'Your account models' : 'Public catalogue'}
              </span>
            </div>

            <ul>
              {visible.map((model) => (
                <ModelRow
                  key={model.id}
                  model={model}
                  selected={selectedId === model.id}
                  pinned={pinned.includes(model.id)}
                  onSelect={() => choose(model)}
                  onPin={() => togglePinned(model.id)}
                />
              ))}
            </ul>

            {visible.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted">
                No model matches these filters.
                <button type="button" className="btn btn-ghost ml-1" onClick={resetFilters}>
                  Clear filters
                </button>
              </div>
            ) : null}

            {filtered.length > visible.length ? (
              <p className="p-2 text-center text-xs text-muted">
                Refine the search to see the remaining {formatTokens(filtered.length - visible.length)}{' '}
                models.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}
