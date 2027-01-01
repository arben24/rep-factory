// Sammelt den Mikrofonton zu Stücken. Er geht nur an die Erkennung im selben Browser.
class Microphone extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.size = processorOptions.size;
    this.samples = new Float32Array(this.size);
    this.filled = 0;
  }
  process([input]) {
    const channel = input[0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      this.samples[this.filled++] = channel[i];
      if (this.filled < this.size) continue;
      this.port.postMessage(this.samples, [this.samples.buffer]);
      this.samples = new Float32Array(this.size);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor('microphone', Microphone);
