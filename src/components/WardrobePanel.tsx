import { useState } from 'react';
import { Shuffle, Check } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  COAT_OPTIONS,
  HAT_OPTIONS,
  type AccessoryId,
  type CapyAppearance,
  type CoatId,
  type HatId,
  type PlayMode,
  type PlayerId,
} from '../shared/types';

interface WardrobePanelProps {
  appearances: Record<PlayerId, CapyAppearance>;
  playMode: PlayMode;
  localRole: PlayerId;
  onChangeAppearance: (playerId: PlayerId, next: CapyAppearance) => void;
  onClose: () => void;
}

type WardrobeTab = 'hat' | 'accessory' | 'coat';

export function WardrobePanel({
  appearances,
  playMode,
  localRole,
  onChangeAppearance,
  onClose,
}: WardrobePanelProps) {
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerId>(
    playMode === 'online' ? localRole : 'p1',
  );
  const [tab, setTab] = useState<WardrobeTab>('hat');

  const activePlayer: PlayerId = playMode === 'online' ? localRole : selectedPlayer;
  const current = appearances[activePlayer];

  const updateField = <K extends keyof CapyAppearance>(key: K, value: CapyAppearance[K]) => {
    onChangeAppearance(activePlayer, { ...current, [key]: value });
  };

  const randomize = () => {
    const randomCoat = COAT_OPTIONS[Math.floor(Math.random() * COAT_OPTIONS.length)].id as CoatId;
    const randomHat = HAT_OPTIONS[Math.floor(Math.random() * HAT_OPTIONS.length)].id as HatId;
    const randomAcc =
      ACCESSORY_OPTIONS[Math.floor(Math.random() * ACCESSORY_OPTIONS.length)].id as AccessoryId;
    onChangeAppearance(activePlayer, {
      ...current,
      coat: randomCoat,
      hat: randomHat,
      accessory: randomAcc,
    });
  };

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <div className="w-full max-w-[920px] rounded-2xl border border-[#f7f5ee]/16 bg-[#131e18]/94 p-5 shadow-2xl">
        {/* Top Row: Player Switcher + Name + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f7f5ee]/10 pb-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-xl font-semibold text-[#f7f5ee] whitespace-nowrap">
              Vestidor en Pareja
            </h2>
            {playMode === 'local' ? (
              <div className="flex items-center gap-1 rounded-lg bg-[#0d1511] p-1 border border-[#f7f5ee]/10">
                {(['p1', 'p2'] as PlayerId[]).map((pid, idx) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setSelectedPlayer(pid)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePlayer === pid
                        ? 'bg-[#ea7b2a] text-[#111b16]'
                        : 'text-[#d3d9d2] hover:text-[#f7f5ee]'
                    }`}
                  >
                    Capibara {idx + 1} · {appearances[pid].name}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs text-[#b5c2b9]">
                Editando tu capibara ({activePlayer === 'p1' ? 'Anfitrión' : 'Invitado'})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs text-[#b5c2b9]">
              <span className="whitespace-nowrap">Nombre</span>
              <input
                type="text"
                maxLength={16}
                value={current.name}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-32 rounded-lg border border-[#f7f5ee]/16 bg-[#0d1511] px-2.5 py-1.5 text-xs font-medium text-[#f7f5ee] focus:border-[#ea7b2a] focus:outline-none"
                placeholder="Nombre..."
              />
            </label>
            <button
              type="button"
              onClick={randomize}
              className="flex items-center gap-1.5 rounded-lg border border-[#f7f5ee]/16 bg-[#1b2b22] px-3 py-1.5 text-xs font-medium text-[#f7f5ee] hover:bg-[#24382d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Aleatorio
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 rounded-lg bg-[#ea7b2a] px-4 py-1.5 text-xs font-semibold text-[#111b16] hover:bg-[#f28a3d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Listo
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="mt-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-lg bg-[#0d1511] p-1 border border-[#f7f5ee]/10">
            {[
              { id: 'hat', label: `Sombreros (${HAT_OPTIONS.length})` },
              { id: 'accessory', label: `Accesorios (${ACCESSORY_OPTIONS.length})` },
              { id: 'coat', label: `Pelaje (${COAT_OPTIONS.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as WardrobeTab)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#253a2f] text-[#f7f5ee]'
                    : 'text-[#a3b3a8] hover:text-[#f7f5ee]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-xs text-[#9fb0a5]">
            Los cambios se ven en vivo en 3D y se sincronizan con tu pareja
          </span>
        </div>

        {/* Options Grid */}
        <div className="capi-scroll mt-3.5 grid max-h-[156px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
          {tab === 'hat' &&
            HAT_OPTIONS.map((opt) => {
              const active = current.hat === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField('hat', opt.id)}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#ea7b2a] bg-[#2a2318]'
                      : 'border-[#f7f5ee]/10 bg-[#18261f] hover:border-[#f7f5ee]/25'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#f7f5ee] truncate">
                      {opt.label}
                    </span>
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                      style={{ backgroundColor: opt.swatchHex }}
                    />
                  </div>
                  <span className="mt-1 text-[11px] text-[#a7b6ac] truncate w-full">
                    {opt.tagline}
                  </span>
                </button>
              );
            })}

          {tab === 'accessory' &&
            ACCESSORY_OPTIONS.map((opt) => {
              const active = current.accessory === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField('accessory', opt.id)}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#ea7b2a] bg-[#2a2318]'
                      : 'border-[#f7f5ee]/10 bg-[#18261f] hover:border-[#f7f5ee]/25'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#f7f5ee] truncate">
                      {opt.label}
                    </span>
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                      style={{ backgroundColor: opt.swatchHex }}
                    />
                  </div>
                  <span className="mt-1 text-[11px] text-[#a7b6ac] truncate w-full">
                    {opt.tagline}
                  </span>
                </button>
              );
            })}

          {tab === 'coat' &&
            COAT_OPTIONS.map((opt) => {
              const active = current.coat === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField('coat', opt.id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#ea7b2a] bg-[#2a2318]'
                      : 'border-[#f7f5ee]/10 bg-[#18261f] hover:border-[#f7f5ee]/25'
                  }`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-full border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${opt.darkHex} 0%, ${opt.baseHex} 55%, ${opt.bellyHex} 100%)`,
                    }}
                  />
                  <span className="text-xs font-semibold text-[#f7f5ee] leading-snug">
                    {opt.label}
                  </span>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}
