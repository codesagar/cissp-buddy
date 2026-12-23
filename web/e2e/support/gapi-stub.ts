/**
 * The Firebase SDK and the Auth emulator talk through gapi.iframes, which Google serves from
 * apis.google.com. The suite may not reach Google, so this stands in for that one script: it
 * carries the same messages between the page and the emulator's hidden frame with postMessage.
 */
function install() {
  type Handler = (data: unknown) => unknown;
  type Message = {
    gapiStub: true;
    kind: 'ready' | 'call' | 'reply';
    name?: string;
    call?: number;
    data?: unknown;
  };
  const page = window as unknown as Record<string, unknown>;
  if (page.gapi) return;
  let calls = 0;
  /** One end of the channel. Calls wait until the other side is loaded and has a handler. */
  const channel = (target: () => Window | null, ready: boolean) => {
    const handlers = new Map<string, Handler>();
    const waiting: Message[] = [];
    const outgoing: Message[] = [];
    const replies = new Map<number, (value: unknown) => void>();
    const readyListeners: (() => void)[] = [];
    const post = (message: Message) => target()?.postMessage(message, '*');
    const run = async (message: Message) =>
      post({
        gapiStub: true,
        kind: 'reply',
        call: message.call,
        data: [await handlers.get(message.name!)!(message.data)],
      });
    window.addEventListener('message', (event) => {
      const message = event.data as Message | null;
      if (event.source !== target() || !message?.gapiStub) return;
      if (message.kind === 'ready') {
        ready = true;
        outgoing.splice(0).forEach(post);
        readyListeners.splice(0).forEach((listener) => listener());
      } else if (message.kind === 'reply') {
        try {
          replies.get(message.call!)?.(message.data);
        } catch {
          // Like the original. The SDK's web-storage callback always throws after it succeeds.
        }
      } else if (handlers.has(message.name!)) void run(message);
      else waiting.push(message);
    });
    return {
      register(name: string, handler: Handler) {
        handlers.set(name, handler);
        waiting
          .splice(0)
          .forEach((message) =>
            handlers.has(message.name!) ? void run(message) : waiting.push(message),
          );
      },
      send(name: string, data: unknown, callback?: (value: unknown) => void) {
        const call = ++calls;
        if (callback) replies.set(call, callback);
        const message: Message = { gapiStub: true, kind: 'call', name, call, data };
        if (ready) post(message);
        else outgoing.push(message);
      },
      restyle: () => Promise.resolve([true]),
      ping: (callback: () => void) =>
        new Promise<void>((resolve) => {
          const done = () => {
            callback();
            resolve();
          };
          if (ready) done();
          else readyListeners.push(done);
        }),
      announce: () => post({ gapiStub: true, kind: 'ready' }),
    };
  };
  const context = {
    async open(
      options: { url: string; where: HTMLElement; attributes?: { style?: object } },
      opened: (frame: unknown) => unknown,
    ) {
      const frame = document.createElement('iframe');
      Object.assign(frame.style, options.attributes?.style);
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
      const side = channel(() => frame.contentWindow, false);
      frame.src = options.url;
      options.where.append(frame);
      return opened(side);
    },
    getParentIframe() {
      const side = channel(() => window.parent, true);
      side.announce();
      return side;
    },
  };
  page.gapi = {
    load: (_name: string, options: { callback: () => void }) =>
      setTimeout(options.callback),
    iframes: {
      Iframe: function Iframe() {},
      CROSS_ORIGIN_IFRAMES_FILTER: {},
      getContext: () => context,
    },
  };
  const requested = new URL(
    (document.currentScript as HTMLScriptElement).src,
  ).searchParams.get('onload');
  const loaded = page[requested || 'gapi_onload'];
  if (typeof loaded === 'function') setTimeout(() => (loaded as () => void)());
}
export const gapiStub = `(${install.toString()})();`;
