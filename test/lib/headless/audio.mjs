// An AudioContext without sound. It is as strict as a browser: values that are no numbers, ramps to nothing, sources started twice
// or stopped before they start and wires to nowhere all throw. Its clock is moved by the page (tick), and sources end on time.
import { Worker as Thread } from 'node:worker_threads';
import { resolveObjectURL } from 'node:buffer';

function number(value, what) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${what}: ${value} is not a finite number`);
  return value;
}
function time(value, what) {
  if (number(value, what) < 0) throw new RangeError(`${what}: time ${value} is negative`);
  return value;
}

class Param {
  constructor(context, value) { Object.assign(this, { context, now: value, plan: [] }); }
  /** Planned values count from the moment they are reached; what lies between them is not followed. */
  settle() { while (this.plan.length && this.plan[0].at <= this.context.currentTime) this.now = this.plan.shift().value; }
  get value() { this.settle(); return this.now; }
  set value(v) { this.now = number(v, 'AudioParam.value'); }
  set(value, at, what) {
    this.settle();
    const event = { value: number(value, what), at: time(at, what) }, i = this.plan.findIndex((e) => e.at > at);
    this.plan.splice(i < 0 ? this.plan.length : i, 0, event);
    return this;
  }
  setValueAtTime(value, at) { return this.set(value, at, 'setValueAtTime'); }
  linearRampToValueAtTime(value, at) { return this.set(value, at, 'linearRampToValueAtTime'); }
  exponentialRampToValueAtTime(value, at) {
    if (value === 0) throw new RangeError('exponentialRampToValueAtTime: the target may not be 0');
    return this.set(value, at, 'exponentialRampToValueAtTime');
  }
  setTargetAtTime(value, at, constant) { time(constant, 'setTargetAtTime'); return this.set(value, at, 'setTargetAtTime'); }
  cancelScheduledValues(at) {
    time(at, 'cancelScheduledValues');
    this.settle();
    this.plan = this.plan.filter((e) => e.at < at);
    return this;
  }
}

class Node {
  constructor(context, params = {}, props = {}) {
    Object.assign(this, { context }, props);
    for (const [name, value] of Object.entries(params)) this[name] = new Param(context, value);
  }
  connect(to) {
    if (!(to instanceof Node || to instanceof Param)) throw new TypeError('connect: not an AudioNode');
    return to;
  }
  disconnect() {}
}

class Source extends Node {
  start(at = 0, offset = 0, duration = Infinity) {
    if (this.from !== undefined) throw new Error('InvalidStateError: a source starts only once');
    this.from = Math.max(time(at, 'start'), this.context.currentTime);
    const rate = this.playbackRate?.value ?? 1, length = this.buffer && !this.loop ? (this.buffer.duration - time(offset, 'start')) / rate : Infinity;
    this.until = this.from + Math.min(length, duration);
    this.context.playing.add(this);
    this.context.started++;
  }
  stop(at = 0) {
    if (this.from === undefined) throw new Error('InvalidStateError: stop before start');
    this.until = Math.max(time(at, 'stop'), this.context.currentTime);
  }
}

class Buffer {
  constructor(channels, length, sampleRate) {
    if (!(channels > 0 && length > 0 && sampleRate >= 8000 && sampleRate <= 96000)) throw new Error(`createBuffer: ${channels} channels, ${length} samples at ${sampleRate} Hz`);
    Object.assign(this, { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, data: Array.from({ length: channels }, () => new Float32Array(length)) });
  }
  getChannelData(channel) { return this.data[channel]; }
  copyToChannel(data, channel) {
    if (data.some((v) => !Number.isFinite(v))) throw new Error('an audio buffer holds NaN');
    this.data[channel].set(data);
  }
}

export class AudioStandIn {
  constructor() {
    Object.assign(this, { sampleRate: 48000, currentTime: 0, state: 'suspended', playing: new Set(), started: 0 });
    this.destination = new Node(this);
    AudioStandIn.opened.push(this);
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  createBuffer(channels, length, rate) { return new Buffer(channels, length, rate); }
  async decodeAudioData(bytes) {
    if (!(bytes instanceof ArrayBuffer && bytes.byteLength)) throw new Error('decodeAudioData: no bytes');
    return this.createBuffer(2, this.sampleRate * 14, this.sampleRate);
  }
  createBufferSource() { return new Source(this, { playbackRate: 1, detune: 0 }, { buffer: null, loop: false }); }
  createOscillator() { return new Source(this, { frequency: 440, detune: 0 }, { type: 'sine' }); }
  createGain() { return new Node(this, { gain: 1 }); }
  createBiquadFilter() { return new Node(this, { frequency: 350, Q: 1, gain: 0, detune: 0 }, { type: 'lowpass' }); }
  createDelay() { return new Node(this, { delayTime: 0 }); }
  createStereoPanner() { return new Node(this, { pan: 0 }); }
  createDynamicsCompressor() { return new Node(this, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
  createWaveShaper() { return new Node(this, {}, { curve: null, oversample: 'none' }); }
  createConvolver() { return new Node(this, {}, { buffer: null, normalize: true }); }

  tick(dt) {
    if (this.state !== 'running') return;
    this.currentTime += dt;
    for (const source of this.playing) {
      if (source.until > this.currentTime) continue;
      this.playing.delete(source);
      source.onended?.();
    }
  }
}
AudioStandIn.opened = [];

const SHIM = `const { parentPort } = require('node:worker_threads');
globalThis.onmessage = null;
globalThis.postMessage = (data, transfer) => parentPort.postMessage(data, transfer);
parentPort.on('message', (data) => globalThis.onmessage({ data }));
`;

/** A browser's Worker made from a blob, run on a thread of node. */
export class WorkerStandIn {
  constructor(url) {
    this.waiting = [];
    resolveObjectURL(url).text().then((code) => {
      if (this.gone) return;
      this.thread = new Thread(SHIM + code, { eval: true });
      this.thread.on('message', (data) => this.onmessage?.({ data }));
      this.thread.on('error', (error) => this.onerror?.({ message: error.message, preventDefault() {} }));
      this.waiting.splice(0).forEach((args) => this.thread.postMessage(...args));
    });
  }
  postMessage(...args) { if (this.thread) this.thread.postMessage(...args); else this.waiting.push(args); }
  terminate() { this.gone = true; this.thread?.terminate(); }
}
