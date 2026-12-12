/*
  Musique et effets sonores du quiz, entièrement synthétisés avec Web Audio :
  aucun fichier audio à charger. Les airs sont des cantiques du domaine public.
*/
window.QuizAudio = (() => {
  "use strict";

  let ctx = null, master, musicGain, duckGain, sfxGain, noiseBuf;
  let musicVol = 0.6, sfxOn = true;

  /* ── Notes ── */
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
    if (!m) throw new Error("Note invalide : " + name);
    return SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12 * (Number(m[3]) + 1);
  }
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

  /* ── Les airs : « note:durée » en temps, « - » pour un silence, « | » entre les mesures.
        Accords : un par mesure, « F/C » pour deux demi-mesures. ── */
  const SONGS = [
    { title: "Vive le vent", bpm: 196, meter: 4, bells: 2,
      mel: `G3 E4 D4 C4 | G3:3 G3:.5 G3:.5 | G3 E4 D4 C4 | A3:4 | A3 F4 E4 D4 | B3:4 | G4 G4 F4 D4 | E4:4 |
            G3 E4 D4 C4 | G3:4 | G3 E4 D4 C4 | A3:3 A3 | A3 F4 E4 D4 | G4 G4 G4 G4 | A4 G4 F4 D4 | C4:3 -:1 |
            E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | E4 D4 D4 E4 | D4:2 G4:2 |
            E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | G4 G4 F4 D4 | C4:4`,
      chords: `C C C F Dm G G7 C  C C C F Dm G G7 C
               C C C C F C D7 G  C C C C F C G7 C` },
    { title: "We Wish You a Merry Christmas", bpm: 168, meter: 3, bells: 1,
      mel: `-:2 D4 | G4 G4:.5 A4:.5 G4:.5 F#4:.5 | E4 E4 E4 | A4 A4:.5 B4:.5 A4:.5 G4:.5 | F#4 D4 D4 |
            B4 B4:.5 C5:.5 B4:.5 A4:.5 | G4 E4 D4:.5 D4:.5 | E4 A4 F#4 | G4:2 D4 |
            G4 G4 G4 | F#4:2 F#4 | G4 F#4 E4 | D4:2 A4 | B4 A4 G4 | D5 D4 D4:.5 D4:.5 | E4 A4 F#4 | G4:3`,
      chords: `G G C A7 D B7 Em D7 G  G D Em D G G D7 G` },
    { title: "Falala (Deck the Halls)", bpm: 178, meter: 4, bells: 2,
      mel: `G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4 B3 C4:2 |
            G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4 B3 C4:2 |
            D4:1.5 E4:.5 F4 D4 | E4:1.5 F4:.5 G4 D4 | E4:.5 F#4:.5 G4 A4:.5 B4:.5 C5 | B4 A4 G4:2 |
            G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 | E4 D4 C4:2`,
      chords: `C C G7/C G7/C  C C G7/C G7/C  G C C/D7 G  C C F/C G7/C` },
    { title: "Les anges dans nos campagnes", bpm: 138, meter: 4, bells: 1,
      mel: `A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 |
            A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 |
            C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 |
            F4 G4 A4 Bb4 | A4:2 G4:2 |
            C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 |
            F4 G4 A4 Bb4 | A4:2 G4:2 | F4:4`,
      chords: `F C/F F C/F  F C/F F C/F  F Gm/C F/Dm C  F/Bb F/C  F Gm/C F/Dm C  F/Bb F/C F` },
    { title: "Mon beau sapin", bpm: 112, meter: 3, bells: 1,
      mel: `-:2 C4 | F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4 C4 |
            F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4:1.5 C5:.5 |
            C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 Bb4:.5 Bb4:1.5 Bb4:.5 | Bb4:.5 G4:.5 C5:1.5 Bb4:.5 | Bb4:.5 A4:.5 A4 C4 |
            F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4:2`,
      chords: `F F F C7 F  F F C7 F  F C7 C7 F  F F C7 F` }
  ];

  function parseChord(tok) {
    const m = /^([A-G][#b]?)(m?)(7?)$/.exec(tok);
    if (!m) throw new Error("Accord invalide : " + tok);
    const root = midi(m[1] + "2");
    const notes = [root + 24, root + 24 + (m[2] ? 3 : 4), root + 24 + 7];
    if (m[3]) notes.push(root + 24 + 10);
    // Ramène les notes de l'accord dans un registre doux, sous la mélodie.
    return { bass: root < 40 ? root + 12 : root, notes: notes.map((n) => (n > 64 ? n - 12 : n)) };
  }

  function compile(song) {
    const ev = [];
    let beat = 0;
    for (const tok of song.mel.split(/\s+/)) {
      if (!tok || tok === "|") continue;
      const [name, d] = tok.split(":");
      const dur = d === undefined ? 1 : parseFloat(d);
      if (name !== "-") ev.push({ b: beat, k: "m", f: hz(midi(name)), d: dur });
      beat += dur;
    }
    const bars = Math.round(beat / song.meter);
    const chords = song.chords.trim().split(/\s+/);
    chords.forEach((tok, bar) => {
      const b0 = bar * song.meter;
      const parts = tok.split("/").map(parseChord);
      const a = parts[0], z = parts[1] || parts[0];
      if (song.meter === 4) {
        ev.push({ b: b0, k: "b", f: hz(a.bass) }, { b: b0 + 1, k: "c", n: a.notes });
        ev.push({ b: b0 + 2, k: "b", f: hz(parts[1] ? z.bass : a.bass + 7) }, { b: b0 + 3, k: "c", n: z.notes });
      } else {
        ev.push({ b: b0, k: "b", f: hz(a.bass) }, { b: b0 + 1, k: "c", n: a.notes }, { b: b0 + 2, k: "c", n: a.notes });
      }
      for (let i = 0; i < song.meter; i++) {
        ev.push({ b: b0 + i, k: "s", v: i === 0 ? 1 : 0.6 });
        if (song.bells > 1) ev.push({ b: b0 + i + 0.5, k: "s", v: 0.3 });
      }
    });
    ev.sort((x, y) => x.b - y.b);
    return { title: song.title, bpm: song.bpm, meter: song.meter, total: beat, bars, chordBars: chords.length, ev };
  }
  const compiled = SONGS.map(compile);

  /* ── Moteur ── */
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -14; master.ratio.value = 4;
    master.connect(ctx.destination);
    musicGain = ctx.createGain(); duckGain = ctx.createGain(); sfxGain = ctx.createGain();
    musicGain.gain.value = musicVol * 0.55; sfxGain.gain.value = 0.9;
    musicGain.connect(duckGain); duckGain.connect(master); sfxGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }
  function resume() {
    if (!ensure()) return false;
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  function env(g, t, attack, peak, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function tone(dest, type, f, t, attack, peak, decay) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    env(g, t, attack, peak, decay);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + attack + decay + 0.05);
    return o;
  }
  function bell(dest, f, t, len, vel) {
    tone(dest, "sine", f, t, 0.004, 0.42 * vel, len);
    tone(dest, "sine", f * 2, t, 0.004, 0.15 * vel, len * 0.6);
    tone(dest, "sine", f * 4.02, t, 0.003, 0.06 * vel, len * 0.3);
    tone(dest, "triangle", f, t, 0.004, 0.1 * vel, len * 0.8);
  }
  function noise(dest, t, dur, peak, type, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
    env(g, t, 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.06);
    return f;
  }
  function sleigh(dest, t, vel) {
    noise(dest, t, 0.07, 0.09 * vel, "bandpass", 8500, 6);
    noise(dest, t + 0.035, 0.09, 0.06 * vel, "bandpass", 10500, 8);
    tone(dest, "sine", 5200, t, 0.002, 0.018 * vel, 0.08);
  }
  function brass(dest, f, t, dur, vel) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.06);
    lp.connect(g); g.connect(dest);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.03);
    g.gain.setValueAtTime(0.16 * vel, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const cents of [0, 7, -7]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = f; o.detune.value = cents;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  /* ── Séquenceur de musique ── */
  let playing = false, order = [], orderPos = 0, cur = null, t0 = 0, idx = 0, pumpId = null;

  function playEvent(e, t, spb) {
    if (e.k === "m") bell(musicGain, e.f, t, Math.max(0.55, e.d * spb * 1.7), 0.9);
    else if (e.k === "b") { tone(musicGain, "triangle", e.f, t, 0.008, 0.2, spb * 1.3); tone(musicGain, "sine", e.f, t, 0.008, 0.22, spb * 1.3); }
    else if (e.k === "c") for (const n of e.n) tone(musicGain, "triangle", hz(n), t, 0.006, 0.045, 0.24);
    else if (e.k === "s") sleigh(musicGain, t, e.v);
  }
  function nextSong(at) {
    cur = compiled[order[orderPos % order.length]];
    orderPos++; t0 = at; idx = 0;
  }
  function pump() {
    if (!playing || !cur) return;
    const now = ctx.currentTime, spb = 60 / cur.bpm;
    while (idx < cur.ev.length && t0 + cur.ev[idx].b * spb < now + 0.3) {
      const t = t0 + cur.ev[idx].b * spb;
      if (t > now - 0.05) playEvent(cur.ev[idx], Math.max(t, now), spb);   // saute ce qui est déjà passé (onglet en veille)
      idx++;
    }
    if (idx >= cur.ev.length) nextSong(Math.max(t0 + cur.total * spb + spb * 2, now + 0.1));
  }
  function startMusic(first) {
    if (!resume()) return;
    stopMusic();
    order = compiled.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (first != null) { order = order.filter((i) => i !== first); order.unshift(first); }
    orderPos = 0; playing = true;
    duckGain.gain.cancelScheduledValues(ctx.currentTime);
    duckGain.gain.setValueAtTime(1, ctx.currentTime);
    nextSong(ctx.currentTime + 0.2);
    pumpId = setInterval(pump, 50);
  }
  function stopMusic() {
    playing = false;
    if (pumpId) { clearInterval(pumpId); pumpId = null; }
  }
  function setMusicVolume(v) {
    musicVol = Math.max(0, Math.min(1, v));
    if (ctx) musicGain.gain.setTargetAtTime(musicVol * 0.55, ctx.currentTime, 0.05);
  }
  function duck(level) {
    if (ctx) duckGain.gain.setTargetAtTime(level, ctx.currentTime, 0.12);
  }

  /* ── Effets sonores ── */
  const SFX = {
    whoosh(t) {
      const f = noise(sfxGain, t, 0.38, 0.2, "bandpass", 300, 1.2);
      f.frequency.exponentialRampToValueAtTime(3500, t + 0.32);
    },
    pop(t, i) {
      const base = 420 + (i || 0) * 90;
      const o = tone(sfxGain, "sine", base, t, 0.004, 0.28, 0.12);
      o.frequency.exponentialRampToValueAtTime(base * 1.8, t + 0.08);
    },
    tick(t, hi) { tone(sfxGain, "square", hi ? 1400 : 900, t, 0.001, 0.05, 0.03); },
    urgent(t) { tone(sfxGain, "triangle", 1320, t, 0.002, 0.2, 0.1); },
    timeup(t) { [392, 330, 262].forEach((f, i) => tone(sfxGain, "triangle", f, t + i * 0.17, 0.01, 0.3, 0.26)); },
    drumroll(t, len) {
      const L = len || 0.75;
      for (let x = 0; x < L; x += 0.034) noise(sfxGain, t + x, 0.05, 0.05 + 0.15 * (x / L), "bandpass", 210 + Math.random() * 70, 0.9);
    },
    tada(t) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(sfxGain, f, t + i * 0.07, 1.4, 0.8));
      [261.63, 329.63, 392].forEach((f) => tone(sfxGain, "triangle", f, t + 0.21, 0.01, 0.1, 1.0));
      for (let i = 0; i < 8; i++) bell(sfxGain, 2093 + Math.random() * 2000, t + 0.3 + i * 0.07, 0.4, 0.2);
      sleigh(sfxGain, t + 0.21, 1.2);
    },
    ding(t) { bell(sfxGain, 1318.5, t, 0.5, 0.6); bell(sfxGain, 1760, t + 0.09, 0.7, 0.6); },
    undo(t) {
      const o = tone(sfxGain, "sine", 440, t, 0.005, 0.2, 0.18);
      o.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    },
    click(t) { tone(sfxGain, "sine", 720, t, 0.002, 0.12, 0.05); },
    jingle(t) { for (let i = 0; i < 10; i++) sleigh(sfxGain, t + i * 0.11, 1.3); },
    fanfare(t) {
      const seq = [["G4", 0, 0.2], ["C5", 0.2, 0.2], ["E5", 0.4, 0.2], ["G5", 0.6, 0.5], ["E5", 1.15, 0.18], ["G5", 1.35, 1.3]];
      for (const [n, at, d] of seq) { brass(sfxGain, hz(midi(n)), t + at, d, 1); bell(sfxGain, hz(midi(n)) * 2, t + at, 0.5, 0.3); }
      for (const n of ["C4", "E4", "G4"]) brass(sfxGain, hz(midi(n)), t + 1.35, 1.3, 0.5);
      for (let i = 0; i < 14; i++) sleigh(sfxGain, t + 0.6 + i * 0.1, 1.1);
    }
  };
  function play(name, arg) {
    if (!sfxOn || !SFX[name] || !resume()) return;
    SFX[name](ctx.currentTime + 0.02, arg);
  }

  return {
    resume, play, duck, startMusic, stopMusic, setMusicVolume,
    setSfx(on) { sfxOn = !!on; },
    get musicPlaying() { return playing; },
    songs: compiled.map((s) => ({ title: s.title, beats: s.total, bars: s.bars, chordBars: s.chordBars, whole: s.total % s.meter === 0 })),
    indexOf(title) { return compiled.findIndex((s) => s.title === title); }
  };
})();
