import { useCallback, useEffect, useRef } from 'react';
import { chooseLookSize } from '../generator/budget';
import { createGeneratorSource } from '../generator/source';
import { createLookPool, ownersChanged, type LookPool } from '../generator/pool';
import { lookHandovers, type LookStates } from '../generator/looks';
import { sameSettings, settingsFromState, stateFromSettings } from '../generator/settings';
import type { GeneratorState } from '../generator/shuffle';
import { CHANNEL, parseMsg } from '../output/protocol';
import type { Renderer } from '../renderer';
import type { Picture } from '../renderer/live-canvas';
import { roomFaces, surfacesForRenderer } from '../room/atlas';
import { createRoomHost } from '../room/host';
import { DEFAULT_ROOM, type RoomSettings } from '../room/settings';
import { CLOSED, type RoomShow } from '../room/show';
import { createPatternSource, type PatternSource } from '../sources/pattern';
import { resolveFaceSources, visibleLookOwners } from '../sources/resolve';
import { createVideoFromBlob, type VideoHandle } from '../sources/video';
import { lookOwners } from '../surfaces/sources';
import type { Surface } from '../surfaces/types';

/**
 * Connects a renderer to the editor over the channel, exactly like the Output window always did:
 * says `hello`, applies the face lists it receives and plays the video it receives. If `onSurfaces`
 * is given it is called INSTEAD of `renderer.setSurfaces` (the simulator uses this to ignore the
 * app's faces while it shows its own layout). The faces it gets are ready to draw (room faces point at
 * their window in the room picture); `fromApp` is true only when the Editor has just sent a face list.
 *
 * Each face picks its own source (video, test pattern or a random-visuals look). The hook keeps the
 * latest faces and `looks` states, owns the look pool, the pattern and the video, and re-resolves what
 * every face shows whenever any of them changes. The Editor's Test pattern button (a `pattern`
 * message) overrides every face.
 *
 * `setUniformSource(true)` makes every face show the same fallback picture (video, else pattern) and
 * ignore looks: the simulator uses it while it shows its own layout, whose ids collide with the app's.
 */
export function useOutputFeed(renderer: Renderer | null, onSurfaces?: (surfaces: Surface[], fromApp: boolean) => void) {
  /** The box and viewing spot the Editor last sent. */
  const roomRef = useRef<RoomSettings | null>(null);
  const handleRef = useRef<VideoHandle | null>(null);
  const patternRef = useRef<PatternSource | null>(null);
  const poolRef = useRef<LookPool | null>(null);
  const uniformRef = useRef(false);
  const applyRef = useRef<(() => void) | null>(null);
  const onSurfacesRef = useRef(onSurfaces);
  onSurfacesRef.current = onSurfaces;

  // A refused autoplay or a backgrounded tab leaves the video paused on one frame.
  const resumeVideo = useCallback(() => {
    const v = handleRef.current?.video;
    if (v?.paused) v.play().catch(() => {});
    patternRef.current?.ensurePlaying();
    poolRef.current?.ensurePlaying();
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') resumeVideo();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [resumeVideo]);

  useEffect(() => {
    if (!renderer) return;
    const ch = new BroadcastChannel(CHANNEL);
    let latest = 0; // guards against out-of-order async video loads
    let force = false; // the Editor's Test pattern button
    let surfaces: Surface[] = [];
    let drawn: Surface[] = surfaces; // `surfaces` as the renderer must draw them
    let show: RoomShow = CLOSED; // what the Editor says the box is doing
    let shownRooms = ''; // which faces were pointed at the room picture
    const room = createRoomHost(() => apply());
    let looks: LookStates = Object.create(null);
    const pattern = createPatternSource(); // null when the browser cannot make it
    patternRef.current = pattern;
    const pool = createLookPool(createGeneratorSource);
    poolRef.current = pool;
    const sent = new Map<string, GeneratorState>(); // what the pool already holds, by owner
    const fallback = new Map<string, GeneratorState>(); // states built here for owners the Editor has not described yet
    // Owner ids of the last pool.sync (null: never synced). The pool is only synced when they change, so a
    // generator factory that fails is retried when the owners change, not on every message (~60/s in a drag).
    let synced: string[] | null = null;
    let lookSize: { w: number; h: number } | null = null; // the look render size in use (hysteresis)
    const syncPool = (ids: string[]) => {
      if (!ownersChanged(synced, ids)) return;
      pool.sync(ids);
      synced = ids;
    };

    /** The one picture every face shows in uniform mode: pattern when forced, else video, else pattern. */
    const uniformVideo = (): HTMLVideoElement | null => {
      if (force && pattern) return pattern.video;
      const video = handleRef.current;
      return video ? video.video : (pattern?.video ?? null);
    };

    const emit = (fromApp: boolean) => {
      if (onSurfacesRef.current) onSurfacesRef.current(drawn, fromApp);
      else renderer.setSurfaces(drawn);
    };
    /** Take the faces to draw; when which of them show the room changed, their slices must follow at once. */
    const setDrawn = (list: Surface[]) => {
      drawn = list;
      const key = list === surfaces ? '' : list.filter((f, i) => f !== surfaces[i]).map((f) => f.id).join();
      if (key === shownRooms) return;
      shownRooms = key;
      emit(false);
    };

    /** Work out what every face shows and hand the renderer the matching videos. */
    const apply = () => {
      if (uniformRef.current) {
        syncPool([]);
        sent.clear();
        fallback.clear();
        pool.setActive(new Set());
        room.update([], roomRef.current ?? DEFAULT_ROOM, show);
        setDrawn(surfaces);
        renderer.setVideo(uniformVideo());
        return;
      }
      const owners = lookOwners(surfaces);
      syncPool(owners.map((f) => f.id));
      const ownerIds = new Set(owners.map((f) => f.id));
      for (const id of [...sent.keys()]) if (!ownerIds.has(id)) sent.delete(id);
      for (const id of [...fallback.keys()]) if (!ownerIds.has(id)) fallback.delete(id);
      for (const f of owners) {
        if (!f.look) continue;
        let state: GeneratorState | undefined = Object.hasOwn(looks, f.id) ? looks[f.id] : undefined;
        if (!state) {
          const cached = fallback.get(f.id);
          state = cached && sameSettings(settingsFromState(cached), f.look) ? cached : stateFromSettings(f.look, Date.now());
          fallback.set(f.id, state);
        }
        if (sent.get(f.id) !== state) {
          pool.setState(f.id, state);
          sent.set(f.id, state);
        }
      }
      const video = handleRef.current;
      room.update(force && pattern ? [] : roomFaces(surfaces), roomRef.current ?? DEFAULT_ROOM, show);
      const resolved = resolveFaceSources(surfaces, {
        patternForce: force,
        hasVideo: video !== null,
        patternAvailable: pattern !== null,
        generatorAvailable: (owner) => pool.hasSource(owner),
        roomAvailable: room.canvas() !== null,
      });
      const visible = visibleLookOwners(resolved);
      lookSize = chooseLookSize(lookSize, visible.size);
      pool.setSize(lookSize.w, lookSize.h); // before setActive: a look switched on draws its first frame at the final size
      pool.setActive(visible);
      const videos = new Map<string, Picture | null>();
      for (const [id, ref] of resolved) {
        videos.set(
          id,
          ref.kind === 'video'
            ? (video?.video ?? null)
            : ref.kind === 'pattern'
              ? (pattern?.video ?? null)
              : ref.kind === 'look'
                ? pool.video(ref.owner)
                : ref.kind === 'room'
                  ? room.canvas()
                  : null,
        );
      }
      setDrawn(surfacesForRenderer(surfaces, resolved));
      renderer.setFaceVideos(videos);
    };
    applyRef.current = apply;
    apply();

    ch.onmessage = async (ev) => {
      const msg = parseMsg(ev.data);
      if (!msg) return;
      if (msg.type === 'surfaces') {
        // A sharer took over a look (its owner deleted or switched away): keep that look's generator
        // source, and its running state until the Editor's `looks` message names the new owner.
        // Only when the owners change (a hand-over always changes them), like the pool sync in `apply`.
        if (ownersChanged(synced, lookOwners(msg.surfaces).map((f) => f.id))) {
          for (const { from, to } of lookHandovers(surfaces, msg.surfaces)) {
            pool.rekey(from, to);
            const running = Object.hasOwn(looks, from) ? looks[from] : fallback.get(from);
            if (running) fallback.set(to, running);
          }
        }
        surfaces = msg.surfaces;
        apply();
        emit(true); // same task as `apply`, so no frame is drawn in between
      } else if (msg.type === 'room') {
        roomRef.current = msg.settings;
        show = msg.show;
        apply();
      } else if (msg.type === 'pattern') {
        force = msg.on;
        apply();
      } else if (msg.type === 'looks') {
        looks = msg.states;
        apply();
      } else if (msg.type === 'audio') {
        pool.setAudio({ bass: msg.bass, treble: msg.treble, vol: msg.vol });
        room.hear({ bass: msg.bass, treble: msg.treble, vol: msg.vol });
      } else if (msg.type === 'video') {
        const mine = ++latest;
        try {
          const next = await createVideoFromBlob(msg.blob);
          if (mine !== latest) {
            next.dispose();
            return;
          }
          const previous = handleRef.current;
          handleRef.current = next;
          try {
            apply();
          } catch (e) {
            handleRef.current = previous;
            next.dispose(); // never leak a video the renderer refused
            throw e;
          }
          // Swap only after the renderer holds the new source, so it never draws a disposed video.
          previous?.dispose();
        } catch (e) {
          console.warn('[hypermapping] output could not load video', e);
        }
      }
    };
    ch.postMessage({ type: 'hello' });

    return () => {
      ch.close();
      latest++; // a load still in flight is now stale: it disposes itself instead of being assigned
      applyRef.current = null;
      handleRef.current?.dispose();
      handleRef.current = null;
      room.dispose();
      pool.dispose();
      poolRef.current = null;
      pattern?.dispose();
      patternRef.current = null;
      renderer.setFaceVideos(new Map());
    };
  }, [renderer]);

  /** On: every face shows the same fallback picture and looks are ignored. Off: per-face sources. */
  const setUniformSource = useCallback((on: boolean) => {
    if (uniformRef.current === on) return;
    uniformRef.current = on;
    applyRef.current?.();
  }, []);

  return { resumeVideo, setUniformSource, roomRef };
}
