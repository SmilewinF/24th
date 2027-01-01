import { useCallback, useEffect, useRef, useState } from 'react';

const BEAT_INTERVAL = 1;

function playThump(ctx, destination, when, startFreq, endFreq, peak, duration) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, when);
  osc.frequency.exponentialRampToValueAtTime(endFreq, when + duration);

  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(peak, when + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

  osc.connect(gain);
  gain.connect(destination);
  osc.start(when);
  osc.stop(when + duration + 0.06);
}

function playHeartbeat(ctx, destination, when) {
  // lub
  playThump(ctx, destination, when, 64, 38, 0.4, 0.2);
  // dub
  playThump(ctx, destination, when + 0.24, 54, 33, 0.24, 0.19);
}

function startAmbience() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;

  const ctx = new AudioCtor();
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.82, now + 0.9);
  master.connect(ctx.destination);

  // A low, breathing drone underneath the pulse.
  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0.0001, now);
  droneGain.gain.exponentialRampToValueAtTime(0.05, now + 2.2);
  droneGain.connect(master);

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 240;
  lowpass.Q.value = 0.6;
  lowpass.connect(droneGain);

  const droneSpecs = [
    [65.41, 'triangle', 0.34],
    [98.0, 'sine', 0.18],
    [130.81, 'sine', 0.1],
    [196.0, 'sine', 0.035],
  ];

  const droneOscillators = droneSpecs.map(([freq, type, level], index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = index === 1 ? 5 : index === 2 ? -6 : 0;
    gain.gain.value = level;
    osc.connect(gain);
    gain.connect(lowpass);
    osc.start(now);
    return osc;
  });

  // Slow swell so the drone never sits perfectly still.
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.frequency.value = 0.09;
  lfoDepth.gain.value = 0.018;
  lfo.connect(lfoDepth);
  lfoDepth.connect(droneGain.gain);
  lfo.start(now);

  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  let nextBeat = ctx.currentTime + 0.12;
  const timer = window.setInterval(() => {
    if (ctx.state !== 'running') return;
    while (nextBeat < ctx.currentTime + 0.3) {
      playHeartbeat(ctx, master, nextBeat);
      nextBeat += BEAT_INTERVAL;
    }
  }, 120);

  return { ctx, master, timer, oscillators: droneOscillators, lfo };
}

function stopAmbience(audio) {
  if (!audio) return;
  const { ctx, master, timer, oscillators, lfo } = audio;
  window.clearInterval(timer);

  try {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
  } catch {
    // The context may already be closed; nothing left to fade.
  }

  window.setTimeout(() => {
    oscillators.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
    });
    try {
      lfo.stop();
    } catch {
      /* already stopped */
    }
    ctx.close().catch(() => {});
  }, 380);
}

/**
 * Web Audio heartbeat + low drone. Off by default, created only after a click.
 */
export function useAmbientSound() {
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef(null);

  const toggleSound = useCallback(() => {
    if (audioRef.current) {
      stopAmbience(audioRef.current);
      audioRef.current = null;
      setSoundOn(false);
      return;
    }

    try {
      const audio = startAmbience();
      if (!audio) return;
      audioRef.current = audio;
      setSoundOn(true);
    } catch {
      audioRef.current = null;
      setSoundOn(false);
    }
  }, []);

  useEffect(
    () => () => {
      stopAmbience(audioRef.current);
      audioRef.current = null;
    },
    [],
  );

  return { soundOn, toggleSound };
}
