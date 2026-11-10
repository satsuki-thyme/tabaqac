/** Coalesce input events and serialize jobs. A superseded read must not start an apply. */
export class ReloadQueue {
    private generation = 0;
    private pending = false;
    private running = false;
    private disposed = false;
    private timer?: ReturnType<typeof setTimeout>;
    private controller?: AbortController;
    private waiters: Array<() => void> = [];
    constructor(private readonly job: (current: () => boolean, signal: AbortSignal) => Promise<void>, private readonly failed: (error: unknown) => void) {}

    request(delay = 100): Promise<void> {
        if (this.disposed) { return Promise.resolve(); }
        this.generation++;
        this.pending = true;
        this.controller?.abort();
        clearTimeout(this.timer);
        const complete = new Promise<void>(resolve => this.waiters.push(resolve));
        this.timer = setTimeout(() => { void this.drain(); }, delay);
        return complete;
    }
    private async drain(): Promise<void> {
        if (this.running || this.disposed) { return; }
        this.running = true;
        try {
            while (this.pending && !this.disposed) {
                this.pending = false;
                const generation = this.generation;
                this.controller = new AbortController();
                try { await this.job(() => !this.disposed && generation === this.generation, this.controller.signal); }
                catch (error) { this.failed(error); }
            }
        } finally {
            this.running = false;
            this.waiters.splice(0).forEach(resolve => resolve());
        }
    }
    dispose(): void {
        this.disposed = true;
        this.generation++;
        this.pending = false;
        clearTimeout(this.timer);
        this.controller?.abort();
        this.waiters.splice(0).forEach(resolve => resolve());
    }
}
