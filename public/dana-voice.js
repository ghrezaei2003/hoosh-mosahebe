export class DanaVoice {
  constructor(config) { this.config = config; this.enabled = false; this.synth = globalThis.speechSynthesis || null; }
  get available() { return !!this.synth && typeof SpeechSynthesisUtterance !== 'undefined'; }
  setEnabled(value) { this.enabled = !!value && this.available; if (!this.enabled) this.stop(); return this.enabled; }
  speak(text) {
    if (!this.enabled || !this.available || !text) return false;
    this.stop(); const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.config.lang || 'fa-IR'; utterance.rate = this.config.rate ?? 1; utterance.pitch = this.config.pitch ?? 1;
    const voices = this.synth.getVoices(); const fa = voices.find(v => v.lang?.toLowerCase().startsWith('fa'));
    if (fa) utterance.voice = fa;
    this.synth.speak(utterance); return true;
  }
  stop() { this.synth?.cancel(); }
}
