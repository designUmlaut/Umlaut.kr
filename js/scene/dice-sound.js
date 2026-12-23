// 주사위 소리: Web Audio로 만든 충돌음(음원 파일 없음). 니체의 바람 소리도 같은 오디오를 씁니다(js/niche/niche3d.js).
let diceAudio = null;
let impactNoise = null;

// Web Audio로 가벼운 주사위 충돌음을 합성합니다. 외부 음원 파일은 필요 없습니다.
function playRollingSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    ensureDiceAudio();
    // 클릭/스페이스바 이벤트에서 오디오를 시작해 자동 재생 제한에 대응합니다.
    diceAudio.resume().then(() => {
      // 탭이 비활성화되어 이미 롤링이 끝났다면 늦게 소리를 시작하지 않습니다.
      if (!throwState || document.hidden) return;
      const elapsed = (millis() - throwState.startTime) / 1000;
      const baseTime = diceAudio.currentTime - elapsed;
      const duration = THROW_DURATION / 1000;
      const hits = [[0.015, 0.18], [duration * 0.45, 0.42],
                    [duration * 0.7, 0.29], [duration * 0.86, 0.18]];
      // 마지막 착지 구간에서 작은 충돌음 간격을 벌리고 음량을 줄입니다.
      for (let t = duration * 0.87; t < duration - 0.09; t += 0.055 + 0.09 * (t / duration)) {
        hits.push([t, 0.13 * (1 - t / duration) / 0.13]);
      }
      for (const [offset, strength] of hits) {
        if (offset >= elapsed) playDiceImpact(baseTime + offset, strength);
      }
    }).catch(error => console.warn('주사위 소리를 시작하지 못했습니다.', error));
  } catch (error) {
    console.warn('주사위 소리 초기화 실패:', error);
  }
}

function playDiceImpact(time, strength) {
  const source = diceAudio.createBufferSource();
  source.buffer = impactNoise;
  source.playbackRate.value = 0.85 + Math.random() * 0.35;
  const filter = diceAudio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1500 + Math.random() * 1000;
  filter.Q.value = 0.65;
  const noiseGain = diceAudio.createGain();
  noiseGain.gain.setValueAtTime(strength, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
  source.connect(filter).connect(noiseGain).connect(diceAudio.destination);
  source.start(time);
  source.stop(time + 0.08);
  source.onended = () => { source.disconnect(); filter.disconnect(); noiseGain.disconnect(); };

  const knock = diceAudio.createOscillator();
  knock.type = 'triangle';
  knock.frequency.setValueAtTime(230 + Math.random() * 80, time);
  knock.frequency.exponentialRampToValueAtTime(95, time + 0.055);
  const toneGain = diceAudio.createGain();
  toneGain.gain.setValueAtTime(strength * 0.6, time);
  toneGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
  knock.connect(toneGain).connect(diceAudio.destination);
  knock.start(time);
  knock.stop(time + 0.08);
  knock.onended = () => { knock.disconnect(); toneGain.disconnect(); };
}

// 주사위가 넘어가며 바닥에 닿을 때의 '탁' 소리: 던질 때의 '타탁다닥' 중 한 번의 충돌음을 그대로 씁니다.
function playTipImpact(strength = 1) {
  try {
    ensureDiceAudio();
    if (!diceAudio || !impactNoise) return;
    diceAudio.resume().then(() => playDiceImpact(diceAudio.currentTime + 0.005, 0.38 * strength)).catch(() => {});
  } catch (_) {}
}

function ensureDiceAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!diceAudio) {
    diceAudio = new AudioContextClass();
    impactNoise = diceAudio.createBuffer(1, Math.ceil(diceAudio.sampleRate * 0.09), diceAudio.sampleRate);
    const samples = impactNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  diceAudio.resume().catch(() => {});
}
