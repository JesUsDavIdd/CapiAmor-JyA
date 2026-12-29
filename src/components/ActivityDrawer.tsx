import { Check, Play, Trophy, X } from 'lucide-react';
import { ACTIVITIES, type ActivityId } from '../shared/types';

interface ActivityDrawerProps {
  currentActivity: ActivityId;
  completedActivities: ActivityId[];
  bestScores: Partial<Record<ActivityId, number>>;
  onSelectActivity: (activity: ActivityId) => void;
  onClose: () => void;
}

export function ActivityDrawer({
  currentActivity,
  completedActivities,
  bestScores,
  onSelectActivity,
  onClose,
}: ActivityDrawerProps) {
  const missions = ACTIVITIES.filter((a) => a.kind === 'mission');
  const minigames = ACTIVITIES.filter((a) => a.kind === 'minigame');

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-[740px] max-h-[86vh] flex flex-col rounded-2xl border border-[#f7f5ee]/16 bg-[#131e18] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#f7f5ee]/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#f7f5ee]">
              Misiones y Minijuegos
            </h2>
            <p className="mt-1 text-xs text-[#a9b8ae]">
              Elijan una aventura cooperativa o un minijuego para disfrutar juntos en el humedal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-[#a9b8ae] hover:bg-[#1e2f26] hover:text-[#f7f5ee] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="capi-scroll mt-5 space-y-6 overflow-y-auto pr-1">
          {/* Cooperative Missions */}
          <div>
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#f7f5ee]">
                Campaña Cooperativa del Humedal
              </h3>
              <span className="font-mono-tabular text-xs text-[#9fb2a6]">
                {missions.filter((m) => completedActivities.includes(m.id)).length}/{missions.length} completadas
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {missions.map((m) => {
                const isActive = currentActivity === m.id;
                const isDone = completedActivities.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectActivity(m.id);
                      onClose();
                    }}
                    className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#ea7b2a] bg-[#241f16]'
                        : 'border-[#f7f5ee]/10 bg-[#18261f] hover:border-[#f7f5ee]/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#f7f5ee]">{m.title}</span>
                      {isDone ? (
                        <Check className="h-4 w-4 shrink-0 text-[#4ec78c]" />
                      ) : (
                        <Play className="h-3.5 w-3.5 shrink-0 text-[#ea7b2a]" />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#b2c1b7]">
                      {m.objective}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fun Couple Minigames */}
          <div className="border-t border-[#f7f5ee]/10 pt-5">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#f7f5ee]">
                Minijuegos en Pareja
              </h3>
              <span className="text-xs text-[#9fb2a6]">
                Desafíos rápidos cronometrados
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {minigames.map((mg) => {
                const isActive = currentActivity === mg.id;
                const best = bestScores[mg.id];
                return (
                  <button
                    key={mg.id}
                    type="button"
                    onClick={() => {
                      onSelectActivity(mg.id);
                      onClose();
                    }}
                    className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#ea7b2a] bg-[#241f16]'
                        : 'border-[#f7f5ee]/10 bg-[#18261f] hover:border-[#f7f5ee]/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#f7f5ee]">{mg.title}</span>
                      <span className="font-mono-tabular text-[11px] text-[#e8b666] shrink-0">
                        {mg.durationSec}s
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#b2c1b7]">
                      {mg.objective}
                    </p>
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#8da395]">
                      <Trophy className="h-3 w-3 text-[#e5b53b]" />
                      <span className="font-mono-tabular">
                        {best ? `Récord: ${best} pts` : 'Sin récord aún'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
