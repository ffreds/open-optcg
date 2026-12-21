export interface ArtUrl {
  url: string;
  base: boolean;
}

export function pageImageUrls(
  html: string,
  pageUrl: string,
  into = new Map<string, ArtUrl>(),
): Map<string, ArtUrl> {
  const pattern =
    /data-src=["']([^"']*\/card\/((?:[A-Z]{1,5}\d{0,2}|P)-\d{3})(_[A-Za-z0-9-]+)?\.png(?:\?[^"']*)?)["']/g;
  for (const [, path, cardNumber, variant] of html.matchAll(pattern)) {
    const known = into.get(cardNumber!);
    if (known && (known.base || variant)) continue;
    into.set(cardNumber!, {
      url: new URL(path!, pageUrl).href,
      base: !variant,
    });
  }
  return into;
}

export function officialImageUrls(html: string, cardNumber: string): string[] {
  const escaped = cardNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `data-src=["']([^"']*\\/${escaped}(?:_[A-Za-z0-9-]+)?\\.png(?:\\?[^"']*)?)["']`,
    "gi",
  );
  return [...new Set([...html.matchAll(pattern)].map((match) => match[1]!))];
}
