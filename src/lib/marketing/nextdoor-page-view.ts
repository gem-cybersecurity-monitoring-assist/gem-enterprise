type Pixel = {
  (...args: unknown[]): void;
  handleRequest?: (...args: unknown[]) => void;
  queue: unknown[][];
  v: number;
};

export type NextdoorPixelWindow = Window & { ndp?: Pixel };

export function eligibleNextdoorPageView({
  enabled, id, pathname, search, hash, optedIn, privacySignal,
}: {
  enabled: boolean;
  id: string;
  pathname: string;
  search: string;
  hash: string;
  optedIn: boolean;
  privacySignal: boolean;
}) {
  return enabled && optedIn && !privacySignal && pathname === "/" && !search && !hash
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
}

/** Only call after checking policy and receiving the visitor's explicit opt-in. */
export function installNextdoorPageView(browser: NextdoorPixelWindow, document: Document, id: string) {
  if (browser.ndp || document.getElementById("gem-nextdoor-page-view")) return null;
  const pixel: Pixel = Object.assign(
    (...args: unknown[]) => {
      if (pixel.handleRequest) pixel.handleRequest.call(pixel, ...args);
      else pixel.queue.push(args);
    },
    { queue: [] as unknown[][], v: 1 },
  );
  const script = document.createElement("script");
  script.id = "gem-nextdoor-page-view";
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://ads.nextdoor.com/public/pixel/ndp.js?id=" + encodeURIComponent(id);
  browser.ndp = pixel;
  pixel("init", id, {});
  pixel("track", "PAGE_VIEW");
  document.head.appendChild(script);
  return script;
}
