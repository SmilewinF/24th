import { useCallback, useEffect, useRef, useState } from 'react';
import { BAR, createRoom, playBar } from '../music';

function startMusic() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;

  const ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 1.5);
  master.connect(ctx.destination);
  const room = createRoom(ctx, master);
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  let bar = 0;
  let next = ctx.currentTime + 0.1;
  const schedule = () => {
    // well ahead, because background tabs only wake once a second
    while (next < ctx.currentTime + 2.5) {
      playBar(ctx, room, next, bar);
      next += BAR;
      bar += 1;
    }
  };
  schedule();
  return { ctx, master, timer: window.setInterval(schedule, 500) };
}

function stopMusic(audio) {
  if (!audio) return;
  const { ctx, master, timer } = audio;
  window.clearInterval(timer);
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + 0.4);
  window.setTimeout(() => ctx.close().catch(() => {}), 500);
}

/** Soft background music. Off until asked for, as browsers require. */
export function useMusic() {
  const [musicOn, setMusicOn] = useState(false);
  const audioRef = useRef(null);

  const toggleMusic = useCallback(() => {
    if (audioRef.current) {
      stopMusic(audioRef.current);
      audioRef.current = null;
    } else {
      audioRef.current = startMusic();
    }
    setMusicOn(audioRef.current !== null);
  }, []);

  useEffect(
    () => () => {
      stopMusic(audioRef.current);
      audioRef.current = null;
    },
    [],
  );

  return { musicOn, toggleMusic };
}
