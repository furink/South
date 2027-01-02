// ═══════════════════════════════════════════════════════════════════════════
// Trilha Ambiente Procedural Offline (Lo-Fi, Chiptune & Synthwave via Web Audio API)
// Independente dos efeitos sonoros do AudioGBA.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const STORAGE_ESTILO = 'gruppenexus_musica_estilo';
  const STORAGE_VOL = 'gruppenexus_musica_vol';
  const ESTILOS_ORDEM = ['lofi', 'chiptune', 'synthwave'];

  // Progressão Lo-Fi quente: Dm9 -> G13 -> Cmaj9 -> Am7
  const ACORDES_LOFI = [
    [146.83, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 349.23],
    [130.81, 196.0, 246.94, 293.66],
    [110.0, 164.81, 220.0, 261.63]
  ];

  // Arpejo Chiptune suave 16-Bit (C maior / Am)
  const NOTAS_CHIPTUNE = [
    261.63, 329.63, 392.0, 523.25,
    293.66, 349.23, 440.0, 523.25,
    220.0, 261.63, 329.63, 392.0,
    196.0, 246.94, 293.66, 392.0
  ];

  // Progressão Synthwave noturna (Am -> F -> G -> Em)
  const ARPEJOS_SYNTHWAVE = [
    220.0, 261.63, 329.63, 440.0,
    174.61, 220.0, 261.63, 349.23,
    196.0, 246.94, 293.66, 392.0,
    164.81, 196.0, 246.94, 329.63
  ];
  const BAIXOS_SYNTHWAVE = [55.0, 43.65, 49.0, 41.2];

  let ativo = false;
  let usuarioEscolheuEstiloManualmente = false;
  let estilo = (() => {
    try {
      const salvo = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_ESTILO) : null;
      return ESTILOS_ORDEM.includes(salvo) ? salvo : 'lofi';
    } catch {
      return 'lofi';
    }
  })();
  let volume = (() => {
    try {
      const salvo = typeof localStorage !== 'undefined' ? Number(localStorage.getItem(STORAGE_VOL)) : NaN;
      return Number.isFinite(salvo) && salvo >= 0 && salvo <= 1 ? salvo : 0.28;
    } catch {
      return 0.28;
    }
  })();

  let audioCtx = null;
  let masterGain = null;
  let filterNode = null;
  let rainSource = null;
  let rainGain = null;
  let rainFilter = null;
  let timerId = null;
  let passo = 0;

  function garantirContexto() {
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return false;
    if (!audioCtx) {
      audioCtx = new Ctx();
      filterNode = audioCtx.createBiquadFilter();
      filterNode.type = 'lowpass';
      filterNode.frequency.value = estilo === 'lofi' ? 900 : (estilo === 'synthwave' ? 1400 : 2200);

      masterGain = audioCtx.createGain();
      masterGain.gain.value = volume * 0.25;

      filterNode.connect(masterGain);
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(() => {});
    }
    return true;
  }

  function tocarNota(freq, duracao, tipo = 'triangle', ganho = 0.25) {
    if (!audioCtx || !filterNode || !ativo) return;
    try {
      const now = audioCtx.currentTime || 0;
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = tipo;
      osc.frequency.setValueAtTime(freq, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(ganho, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duracao);

      osc.connect(env);
      env.connect(filterNode);
      osc.start(now);
      osc.stop(now + duracao + 0.03);
    } catch {}
  }

  function agendarTick() {
    if (!ativo) return;
    if (filterNode && audioCtx) {
      filterNode.frequency.value = estilo === 'lofi' ? 900 : (estilo === 'synthwave' ? 1400 : 2200);
    }
    if (estilo === 'lofi') {
      if (passo % 8 === 0) {
        const acorde = ACORDES_LOFI[(passo / 8) % ACORDES_LOFI.length];
        acorde.forEach((n, idx) => tocarNota(n, 2.5, 'sine', idx === 0 ? 0.28 : 0.14));
      }
      if (passo % 4 === 2) {
        const melodia = [523.25, 493.88, 440.0, 392.0];
        tocarNota(melodia[Math.floor(passo / 4) % melodia.length], 0.55, 'triangle', 0.12);
      }
    } else if (estilo === 'synthwave') {
      const idxArp = passo % ARPEJOS_SYNTHWAVE.length;
      const notaArp = ARPEJOS_SYNTHWAVE[idxArp];
      tocarNota(notaArp, 0.22, 'sawtooth', 0.075);
      // Baixo pulsante em oitavas (sawtooth filtrado em ~1400 Hz)
      if (passo % 2 === 0) {
        const base = BAIXOS_SYNTHWAVE[Math.floor(idxArp / 4) % BAIXOS_SYNTHWAVE.length];
        const oitavaAlta = (passo % 4) === 2;
        tocarNota(oitavaAlta ? base * 2 : base, 0.28, 'sawtooth', oitavaAlta ? 0.09 : 0.13);
      }
    } else {
      const nota = NOTAS_CHIPTUNE[passo % NOTAS_CHIPTUNE.length];
      tocarNota(nota, 0.24, 'square', 0.08);
      if (passo % 4 === 0) {
        tocarNota(nota / 2, 0.55, 'triangle', 0.16);
      }
    }
    passo = (passo + 1) % 32;
  }

  function pararChuva() {
    if (rainSource) {
      try { rainSource.stop(); } catch {}
      try { rainSource.disconnect(); } catch {}
      rainSource = null;
    }
    if (rainGain) {
      try { rainGain.disconnect(); } catch {}
      rainGain = null;
    }
    if (rainFilter) {
      try { rainFilter.disconnect(); } catch {}
      rainFilter = null;
    }
  }

  function sincronizarClima() {
    if (!ativo || !audioCtx || !masterGain) {
      pararChuva();
      return false;
    }
    const climaEfetivo = root.GruppeClima?.obterClimaEfetivo?.() || root.GruppeClima?.obterClima?.() || 'limpo';
    const precisaChuva = climaEfetivo === 'chuva' || climaEfetivo === 'tempestade';
    if (!precisaChuva) {
      pararChuva();
      return false;
    }
    if (rainGain && rainFilter) {
      rainGain.gain.value = climaEfetivo === 'tempestade' ? 0.36 : 0.22;
      rainFilter.frequency.value = climaEfetivo === 'tempestade' ? 760 : 950;
      return true;
    }
    if (typeof audioCtx.createBuffer !== 'function' || typeof audioCtx.createBufferSource !== 'function') {
      return false;
    }
    try {
      const sampleRate = audioCtx.sampleRate || 44100;
      const len = sampleRate * 2;
      const buffer = audioCtx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      let ultimo = 0;
      for (let i = 0; i < len; i++) {
        const branco = Math.random() * 2 - 1;
        // Ruído marrom/rosa suave para textura orgânica de chuva
        data[i] = (ultimo + 0.04 * branco) / 1.04;
        ultimo = data[i];
        data[i] *= 2.4;
      }
      rainSource = audioCtx.createBufferSource();
      rainSource.buffer = buffer;
      rainSource.loop = true;

      rainFilter = audioCtx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = climaEfetivo === 'tempestade' ? 760 : 950;

      rainGain = audioCtx.createGain();
      rainGain.gain.value = climaEfetivo === 'tempestade' ? 0.36 : 0.22;

      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(masterGain);
      rainSource.start();
      return true;
    } catch {
      pararChuva();
      return false;
    }
  }

  function iniciarSequenciador() {
    pararSequenciador();
    const intervaloMs = estilo === 'lofi' ? 340 : (estilo === 'synthwave' ? 180 : 220);
    agendarTick();
    timerId = setInterval(agendarTick, intervaloMs);
    sincronizarClima();
  }

  function pararSequenciador() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    pararChuva();
  }

  function sincronizarUI() {
    if (typeof document === 'undefined') return;
    const btnPlay = document.getElementById('btnToggleMusica');
    if (btnPlay) {
      btnPlay.textContent = ativo ? '🎵 Música: On' : '🎵 Música: Off';
      btnPlay.classList.toggle('ia-ativa', ativo);
    }
    const btnEstilo = document.getElementById('btnEstiloMusica');
    if (btnEstilo) {
      btnEstilo.textContent = estilo === 'lofi'
        ? '🎹 Estilo: Lo-Fi'
        : (estilo === 'synthwave' ? '🌆 Estilo: Synthwave' : '👾 Estilo: Chiptune');
    }
    const slider = document.getElementById('musicaVolumeSlider');
    if (slider) {
      slider.value = String(Math.round(volume * 100));
    }
    const pct = document.getElementById('musicaVolumePct');
    if (pct) {
      pct.textContent = `${Math.round(volume * 100)}%`;
    }
  }

  function alternar() {
    ativo = !ativo;
    if (ativo) {
      if (!garantirContexto()) {
        ativo = false;
      } else {
        iniciarSequenciador();
      }
    } else {
      pararSequenciador();
    }
    sincronizarUI();
    return ativo;
  }

  function alternarEstilo() {
    const idx = ESTILOS_ORDEM.indexOf(estilo);
    estilo = ESTILOS_ORDEM[(idx + 1) % ESTILOS_ORDEM.length];
    usuarioEscolheuEstiloManualmente = true;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_ESTILO, estilo);
      }
    } catch {}
    if (ativo) {
      iniciarSequenciador();
    }
    sincronizarUI();
    return estilo;
  }

  function definirModo(modo) {
    const normalizado = String(modo || '').trim().toLowerCase();
    if (normalizado === 'off') {
      ativo = false;
      pararSequenciador();
      sincronizarUI();
      return 'off';
    }
    if (!ESTILOS_ORDEM.includes(normalizado)) {
      return ativo ? estilo : 'off';
    }
    estilo = normalizado;
    usuarioEscolheuEstiloManualmente = true;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_ESTILO, estilo);
      }
    } catch {}
    if (!garantirContexto()) {
      ativo = false;
      pararSequenciador();
      sincronizarUI();
      return 'off';
    }
    ativo = true;
    iniciarSequenciador();
    sincronizarUI();
    return estilo;
  }

  // Pareamento suave ao ativar o modo visual Anime Cyberpunk com a música ligada.
  // Nunca sobrescreve escolhas manuais posteriores do usuário.
  function sugerirEstiloPorVisual(estiloVisual) {
    const normalizado = String(estiloVisual || '').trim().toLowerCase();
    if (normalizado !== 'cyberpunk' || !ativo || usuarioEscolheuEstiloManualmente || estilo === 'synthwave') {
      return false;
    }
    estilo = 'synthwave';
    iniciarSequenciador();
    sincronizarUI();
    return true;
  }

  function definirVolume(v) {
    const num = Number(v);
    if (!Number.isFinite(num)) return volume;
    volume = Math.max(0, Math.min(1, num));
    if (masterGain && audioCtx) {
      masterGain.gain.value = volume * 0.25;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_VOL, String(volume));
      }
    } catch {}
    sincronizarUI();
    return volume;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      const slider = document.getElementById('musicaVolumeSlider');
      if (slider) {
        slider.addEventListener('input', (e) => {
          definirVolume(Number(e.target.value) / 100);
        });
      }
      sincronizarUI();
    });
  }

  function ativarPresetFoco() {
    estilo = 'lofi';
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_ESTILO, estilo);
      }
    } catch {}
    const climaAtual = root.GruppeClima?.obterClimaEfetivo?.() || root.GruppeClima?.obterClima?.() || 'limpo';
    if (climaAtual === 'limpo') {
      root.GruppeClima?.definirClima?.('chuva');
    }
    if (!ativo) {
      alternar();
    } else {
      iniciarSequenciador();
      sincronizarUI();
    }
    return { ativo, estilo, chuva: Boolean(rainSource) };
  }

  function tocarTrovao({ forcar = false } = {}) {
    const audioSfxHabilitado = Boolean(root.AudioGBA?.enabled);
    if (!forcar && !ativo && !audioSfxHabilitado) return false;
    if (!audioCtx && !forcar) return false;
    if (!audioCtx && forcar && !garantirContexto()) return false;
    if (typeof audioCtx.createBuffer !== 'function' || typeof audioCtx.createBufferSource !== 'function') {
      return false;
    }
    try {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      const sampleRate = audioCtx.sampleRate || 44100;
      const duracao = 1.8;
      const len = Math.floor(sampleRate * duracao);
      const buffer = audioCtx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      let ultimo = 0;
      for (let i = 0; i < len; i++) {
        const branco = Math.random() * 2 - 1;
        // Ruído marrom profundo para retumbo de trovão
        ultimo = (ultimo + 0.03 * branco) / 1.03;
        data[i] = ultimo * 3.2;
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      const now = audioCtx.currentTime || 0;
      filter.frequency.setValueAtTime(220, now);
      if (typeof filter.frequency.exponentialRampToValueAtTime === 'function') {
        filter.frequency.exponentialRampToValueAtTime(65, now + duracao);
      }

      const gain = audioCtx.createGain();
      const pico = Math.max(0.08, (ativo ? volume : 0.45) * 0.6);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(pico, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(pico * 0.45, now + 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duracao);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      src.start(now);
      src.stop(now + duracao + 0.05);
      return true;
    } catch {
      return false;
    }
  }

  // Micro efeito sonoro curto opcional para o Cut-In Anime ("Overdrive Banner")
  function tocarCutInAnime({ tipo = 'overdrive', forcar = false } = {}) {
    const audioSfxHabilitado = Boolean(root.AudioGBA?.enabled);
    if (!forcar && !ativo && !audioSfxHabilitado) return false;
    if (!audioCtx && !garantirContexto()) return false;
    if (typeof audioCtx.createOscillator !== 'function' || typeof audioCtx.createGain !== 'function') {
      return false;
    }
    try {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime || 0;
      const notas = tipo === 'alerta'
        ? [392.0, 293.66]
        : (tipo === 'verde' ? [440.0, 554.37, 659.25] : [329.63, 493.88, 659.25]);
      const onda = tipo === 'alerta' ? 'sawtooth' : 'triangle';
      const baseVol = Math.max(0.05, (ativo ? volume : 0.35) * 0.28);

      notas.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        const t0 = now + i * 0.055;
        const dur = tipo === 'alerta' ? 0.095 : 0.11;
        osc.type = onda;
        osc.frequency.setValueAtTime(freq, t0);
        if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
          osc.frequency.exponentialRampToValueAtTime(tipo === 'alerta' ? freq * 0.9 : freq * 1.04, t0 + dur);
        }
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(baseVol, t0 + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(env);
        env.connect(filterNode || audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });
      return true;
    } catch {
      return false;
    }
  }

  const api = {
    alternar,
    alternarEstilo,
    definirModo,
    sugerirEstiloPorVisual,
    definirVolume,
    sincronizarClima,
    tocarTrovao,
    tocarCutInAnime,
    ativarPresetFoco,
    sincronizarUI,
    isAtivo: () => ativo,
    isChuvaAtiva: () => Boolean(rainSource),
    obterEstilo: () => estilo,
    obterVolume: () => volume,
    isEscolhaManual: () => usuarioEscolheuEstiloManualmente
  };

  root.GruppeMusicaAmbiente = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
