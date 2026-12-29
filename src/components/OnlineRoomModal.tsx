import { useState } from 'react';
import { Copy, Check, Wifi, WifiOff, Users, X, LogOut } from 'lucide-react';
import type { ConnectionStatus, PlayMode, PlayerId } from '../shared/types';

interface OnlineRoomModalProps {
  playMode: PlayMode;
  localRole: PlayerId;
  roomCode: string | null;
  connectionStatus: ConnectionStatus;
  pingMs: number | null;
  partnerConnected: boolean;
  errorMessage: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function OnlineRoomModal({
  playMode,
  localRole,
  roomCode,
  connectionStatus,
  pingMs,
  partnerConnected,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onClose,
}: OnlineRoomModalProps) {
  const [joinInput, setJoinInput] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinInput.trim().toUpperCase();
    if (clean.length < 4) return;
    onJoinRoom(clean);
  };

  const statusLabel =
    connectionStatus === 'connected'
      ? 'Conectado'
      : connectionStatus === 'connecting'
        ? 'Conectando...'
        : connectionStatus === 'reconnecting'
          ? 'Reconectando...'
          : 'Sin sala activa';

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-[460px] rounded-2xl border border-[#f7f5ee]/16 bg-[#131e18] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#f7f5ee]/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#f7f5ee]">
              Sala Online en Pareja
            </h2>
            <p className="mt-1 text-xs text-[#a9b8ae]">
              Jueguen desde dos computadoras con sincronización en tiempo real por código.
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

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-[#e0625c]/40 bg-[#361a1a] px-3.5 py-2.5 text-xs text-[#ffd5d3]">
            {errorMessage}
          </div>
        )}

        {playMode === 'online' && roomCode ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#f7f5ee]/12 bg-[#0d1511] p-4">
              <div className="flex items-center justify-between text-xs text-[#a9b8ae]">
                <span>Código de sala</span>
                <span className="font-mono-tabular text-[#d5e0d8]">
                  {statusLabel}
                  {pingMs !== null ? ` · ${pingMs} ms` : ''}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="font-mono-tabular text-3xl font-semibold tracking-widest text-[#f7f5ee]">
                  {roomCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 rounded-lg border border-[#f7f5ee]/16 bg-[#1b2b22] px-3 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#24382d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#3d9970]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copiado' : 'Copiar código'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#cad5ce] px-1">
              <span className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#ea7b2a]" />
                Tu rol: {localRole === 'p1' ? 'Capibara 1 (Anfitrión)' : 'Capibara 2 (Invitado)'}
              </span>
              <span className={partnerConnected ? 'text-[#5cd69a] font-medium' : 'text-[#e5b567]'}>
                {partnerConnected ? 'Pareja conectada' : 'Esperando a tu pareja...'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/16 bg-[#1a2720] px-4 py-2.5 text-xs font-medium text-[#e6c7c5] hover:bg-[#2a2020] transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir y volver a local
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#ea7b2a] px-5 py-2.5 text-xs font-semibold text-[#111b16] hover:bg-[#f28a3d] transition-colors whitespace-nowrap cursor-pointer"
              >
                Continuar jugando
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div>
              <button
                type="button"
                onClick={onCreateRoom}
                disabled={connectionStatus === 'connecting'}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ea7b2a] px-4 py-3 text-sm font-semibold text-[#111b16] hover:bg-[#f28a3d] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Wifi className="h-4 w-4" />
                {connectionStatus === 'connecting' ? 'Creando sala...' : 'Crear nueva sala online'}
              </button>
              <p className="mt-2 text-xs text-[#9cb0a3]">
                Genera un código de 6 caracteres para compartir con tu pareja.
              </p>
            </div>

            <div className="border-t border-[#f7f5ee]/10 pt-5">
              <form onSubmit={handleJoinSubmit} className="space-y-3">
                <label className="block text-xs font-medium text-[#d6dfd8]">
                  O ingresa el código de tu pareja
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    maxLength={6}
                    placeholder="Ej. K7M9P2"
                    className="font-mono-tabular flex-1 rounded-xl border border-[#f7f5ee]/16 bg-[#0d1511] px-3.5 py-2.5 text-sm uppercase tracking-widest text-[#f7f5ee] placeholder:text-[#6f8276] focus:border-[#ea7b2a] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={joinInput.trim().length < 4 || connectionStatus === 'connecting'}
                    className="rounded-xl border border-[#f7f5ee]/20 bg-[#21342a] px-4 py-2.5 text-sm font-semibold text-[#f7f5ee] hover:bg-[#2b4336] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Unirme
                  </button>
                </div>
              </form>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#8fa396] pt-1">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>Reconexión automática integrada si cambia la señal de red.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
