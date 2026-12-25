// Hands the microphone's sound to the page in tenth-of-a-second pieces.
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.held = new Float32Array(1600); this.n = 0; }
  process([[channel]]) {
    if (channel) for (const v of channel) { this.held[this.n++] = v; if (this.n === this.held.length) { this.port.postMessage(this.held.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor('tap', Tap);
