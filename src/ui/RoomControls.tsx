import { ROOM_LIMITS, type RoomSettings } from '../room/settings';
import type { AudioStatus } from './useAudioReactor';
import { ROOM_SIDES, type RoomFace, type RoomSide } from '../surfaces/types';

const SIDE_LABEL: Record<RoomSide, string> = { front: 'Front', right: 'Right', left: 'Left', top: 'Top', back: 'Back' };

const AUDIO_PROBLEM: Partial<Record<AudioStatus, string>> = {
  denied: 'The microphone is blocked. Allow it in the browser, then try again.',
  'no-mic': 'No microphone found, or something else is using it.',
  unsupported: "This browser can't listen to sound.",
};

interface NumProps {
  label: string;
  unit: string;
  value: number;
  /** Shown value = stored value x scale (100 for centimetres). */
  scale: number;
  limits: readonly [number, number];
  onChange: (v: number) => void;
}

function Num({ label, unit, value, scale, limits, onChange }: NumProps) {
  return (
    <label className="flex items-center gap-1 text-xs text-zinc-300">
      {label}
      <input
        type="number"
        className="min-h-11 w-20 select-text rounded-lg bg-zinc-800 px-2 text-base text-white"
        value={Math.round(value * scale)}
        min={Math.round(limits[0] * scale)}
        max={Math.round(limits[1] * scale)}
        onChange={(e) => {
          const v = e.target.valueAsNumber / scale;
          if (v >= limits[0] && v <= limits[1]) onChange(v); // half-typed numbers are simply ignored
        }}
      />
      {unit}
    </label>
  );
}

interface Props {
  face: RoomFace;
  settings: RoomSettings;
  /** The 3D code is still on its way: faces show their fallback until then. */
  loading: boolean;
  /** The room cannot run in this browser: faces show their fallback. */
  failed: boolean;
  /** The viewer cannot see this side from where they stand. */
  outOfSight: boolean;
  /** The box is open or opening. */
  open: boolean;
  audioStatus: AudioStatus;
  /** Start or stop the microphone. Call straight from the tap: browsers insist. */
  onListen: () => void;
  onOpen: () => void;
  /** The labelled lines are showing instead of the scene. */
  check: boolean;
  onCheck: (on: boolean) => void;
  onFace: (f: RoomFace) => void;
  onSettings: (s: RoomSettings) => void;
}

/** Which side of the box the selected face is, the box's size, and where people stand. */
export function RoomControls({ face, settings, loading, failed, outOfSight, open, audioStatus, onListen, onOpen, check, onCheck, onFace, onSettings }: Props) {
  const { box, viewer } = settings;
  const setBox = (patch: Partial<RoomSettings['box']>) => onSettings({ ...settings, box: { ...box, ...patch } });
  const setViewer = (patch: Partial<RoomSettings['viewer']>) => onSettings({ ...settings, viewer: { ...viewer, ...patch } });
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="min-h-14 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 px-8 text-base font-bold text-black disabled:opacity-40"
          disabled={check || failed}
          title="Or press the O key (it works in Play mode too)"
          onClick={onOpen}
        >
          {open ? 'CLOSE THE BOX' : 'OPEN THE BOX'}
        </button>
        <button
          aria-pressed={audioStatus === 'listening'}
          className={`min-h-14 rounded-xl px-5 text-sm disabled:opacity-40 ${audioStatus === 'listening' ? 'bg-cyan-500 font-medium text-black' : 'bg-zinc-700'}`}
          disabled={audioStatus === 'starting' || audioStatus === 'unsupported'}
          title="The core beats with the bass and the stars glitter with the high notes. Sensitivity is in Visuals."
          onClick={onListen}
        >
          {audioStatus === 'listening' ? 'Stop listening' : 'Listen to music'}
        </button>
        {AUDIO_PROBLEM[audioStatus] && <span className="text-xs text-amber-400">{AUDIO_PROBLEM[audioStatus]}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-zinc-400">This face is</span>
        {ROOM_SIDES.map((side) => (
          <button
            key={side}
            aria-pressed={side === face.side}
            className={`min-h-11 rounded-lg px-4 text-xs ${side === face.side ? 'bg-cyan-500 font-medium text-black' : 'bg-zinc-800 text-white'}`}
            onClick={() => onFace({ ...face, side })}
          >
            {SIDE_LABEL[side]}
          </button>
        ))}
        <button
          className="min-h-11 rounded-lg bg-zinc-700 px-4 text-xs"
          onClick={() => onFace({ ...face, turn: ((face.turn + 1) % 4) as RoomFace['turn'] })}
        >
          Turn
        </button>
        <button
          aria-pressed={check}
          className={`min-h-11 rounded-lg px-4 text-xs ${check ? 'bg-cyan-500 font-medium text-black' : 'bg-zinc-700'}`}
          onClick={() => onCheck(!check)}
        >
          Check corners
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-zinc-400">Box</span>
        <Num label="W" unit="cm" scale={100} limits={ROOM_LIMITS.size} value={box.width} onChange={(width) => setBox({ width })} />
        <Num label="H" unit="cm" scale={100} limits={ROOM_LIMITS.size} value={box.height} onChange={(height) => setBox({ height })} />
        <Num label="D" unit="cm" scale={100} limits={ROOM_LIMITS.size} value={box.depth} onChange={(depth) => setBox({ depth })} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-zinc-400">You stand</span>
        <Num label="Away" unit="cm" scale={100} limits={ROOM_LIMITS.distance} value={viewer.distance} onChange={(distance) => setViewer({ distance })} />
        <Num label="To the side" unit="°" scale={1} limits={ROOM_LIMITS.sideDeg} value={viewer.sideDeg} onChange={(sideDeg) => setViewer({ sideDeg })} />
        <Num label="Eyes above the box's base" unit="cm" scale={100} limits={ROOM_LIMITS.eyeHeight} value={viewer.eyeHeight} onChange={(eyeHeight) => setViewer({ eyeHeight })} />
      </div>
      {loading && <p className="text-xs text-cyan-300">Loading the room… this can take a few seconds.</p>}
      {failed && <p className="text-xs text-amber-400">This browser could not start the room, so these faces show the video or test pattern.</p>}
      {!failed && outOfSight && (
        <p className="text-xs text-amber-400">You can't see this side from where you stand, so it stays dark. Change "To the side" or pick another side.</p>
      )}
    </div>
  );
}
