// A running timer and its unsaved result live outside the rendered page.
export class Stopwatch {
  constructor(now = () => performance.now(), timestamp = () => new Date().toISOString()) {
    this.now = now;
    this.timestamp = timestamp;
    this.reset();
  }
  reset() { this.running = false; this.startedAt = null; this.draft = null; }
  start() {
    if (this.running || this.draft) return false;
    this.startedAt = this.now();
    this.running = true;
    return true;
  }
  elapsed() { return this.running ? Math.max(0, this.now() - this.startedAt) / 1000 : this.draft?.seconds || 0; }
  stop(interrupted = false) {
    if (!this.running) return this.draft;
    const seconds = Math.round(this.elapsed() * 1000) / 1000;
    this.running = false;
    this.draft = {seconds, measuredAt: this.timestamp(), notes: '', interrupted};
    return this.draft;
  }
}
