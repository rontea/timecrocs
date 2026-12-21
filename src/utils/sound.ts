import { SoundType } from '../types/index.js';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export function getAudioVolume(): number {
  const v = localStorage.getItem('chronos_audio_volume');
  return v !== null ? Math.max(0, Math.min(1, parseFloat(v))) : 0.8;
}

export function setAudioVolume(vol: number) {
  const clamped = Math.max(0, Math.min(1, vol));
  localStorage.setItem('chronos_audio_volume', clamped.toString());
}

export function playSound(type: SoundType) {
  try {
    const masterVol = getAudioVolume();
    if (masterVol <= 0.01) return;

    const ctx = getAudioContext();
    const now = ctx.currentTime;

    switch (type) {
      case 'soft_bell': {
        // Dual sine wave bell chime
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, now); // C5
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(659.25, now); // E5

        gain.gain.setValueAtTime(0.3 * masterVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.2);
        osc2.stop(now + 1.2);
        break;
      }

      case 'metallic_ding': {
        // High crisp metallic ring
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.3);

        gain.gain.setValueAtTime(0.4 * masterVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.5);
        break;
      }

      case 'crystal_pulse': {
        // Crystal resonance sequence
        const freqs = [587.33, 880, 1174.66]; // D5, A5, D6
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const startTime = now + idx * 0.08;

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, startTime);

          gain.gain.setValueAtTime(0.25 * masterVol, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.6);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(startTime);
          osc.stop(startTime + 0.6);
        });
        break;
      }

      case 'executive_alert': {
        // Executive double chime (C5 -> G5)
        const notes = [
          { freq: 523.25, time: 0, duration: 0.2 },
          { freq: 783.99, time: 0.15, duration: 0.6 }
        ];

        notes.forEach(({ freq, time, duration }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + time;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.35 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + duration);
        });
        break;
      }

      case 'subtle_click': {
        // Soft pop / click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.08);

        gain.gain.setValueAtTime(0.25 * masterVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }

      case 'singing_bowl': {
        // Resonant Tibetan singing bowl with inharmonic overtones
        const bowlFreqs = [261.63, 525.1, 728.3, 1140.2];
        bowlFreqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq + (idx === 0 ? 0 : Math.sin(idx) * 2), now);

          const weight = idx === 0 ? 0.35 : 0.12 / idx;
          gain.gain.setValueAtTime(weight * masterVol, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now);
          osc.stop(now + 2.2);
        });
        break;
      }

      case 'marimba': {
        // Warm acoustic woody marimba 4-note ascending chord (F4 -> A4 -> C5 -> E5)
        const notes = [349.23, 440.00, 523.25, 659.25];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + i * 0.07;

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.35 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + 0.45);
        });
        break;
      }

      case 'sonar_ping': {
        // Submarine sonar / radar pulse with echo
        const pings = [
          { time: 0, amp: 0.4, decay: 1.4 },
          { time: 0.22, amp: 0.12, decay: 0.9 }
        ];
        pings.forEach(({ time, amp, decay }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + time;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(1760, t); // A6
          osc.frequency.exponentialRampToValueAtTime(1600, t + decay);

          gain.gain.setValueAtTime(amp * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + decay);
        });
        break;
      }

      case 'harbor_bell': {
        // Deep majestic harbor/church bell toll
        const harmonics = [220, 442, 663, 1105];
        harmonics.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);

          const amp = (idx === 0 ? 0.38 : 0.15 / idx) * masterVol;
          gain.gain.setValueAtTime(amp, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now);
          osc.stop(now + 2.0);
        });
        break;
      }

      case 'retro_synth': {
        // 8-bit cheerful arcade sparkle arpeggio
        const arpeggio = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
        arpeggio.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + i * 0.055;

          osc.type = 'square';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.18 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + 0.2);
        });
        break;
      }

      case 'celestial_harp': {
        // Cascading harp glissando sweeping upwards
        const harpNotes = [659.25, 783.99, 987.77, 1174.66, 1567.98]; // E5, G5, B5, D6, G6
        harpNotes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.06;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.25 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + 0.8);
        });
        break;
      }

      case 'glass_ping': {
        // Ultra-pure crystal wine glass ping with long shimmer
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(2093, now); // C7
        osc.frequency.exponentialRampToValueAtTime(2050, now + 1.8);

        gain.gain.setValueAtTime(0.32 * masterVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 1.8);
        break;
      }

      case 'digital_pulse': {
        // Modern sci-fi UI confirmation double-pulse
        const pulses = [
          { freq: 880, time: 0, dur: 0.08 },
          { freq: 1320, time: 0.1, dur: 0.18 }
        ];
        pulses.forEach(({ freq, time, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + time;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.3 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + dur);
        });
        break;
      }

      case 'deep_gong': {
        // Warm meditative bass gong swell
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(110, now); // A2
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(221, now);

        gain.gain.setValueAtTime(0.05 * masterVol, now);
        gain.gain.linearRampToValueAtTime(0.4 * masterVol, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 2.5);
        osc2.stop(now + 2.5);
        break;
      }

      case 'chime':
      default: {
        // Standard pleasant triple chime
        const notes = [440, 554.37, 659.25]; // A4, C#5, E5
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + i * 0.1;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.3 * masterVol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t);
          osc.stop(t + 0.5);
        });
        break;
      }
    }
  } catch (err) {
    console.warn('Audio play error:', err);
  }
}
