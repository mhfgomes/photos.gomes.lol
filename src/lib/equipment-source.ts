/** Nome legível da fonte das especificações: o título do artigo e o sítio, quando se conseguem tirar do endereço. */
export function specSourceLabel(address: string, title?: string) {
  const url = URL.parse(address);
  if (!url) return { site: address, title: title ?? '' };
  const wikipedia = /(^|\.)wikipedia\.org$/i.test(url.hostname);
  const site = wikipedia ? 'Wikipédia' : url.hostname.replace(/^www\./, '');
  if (title) return { site, title };
  const article = wikipedia ? url.pathname.match(/^\/wiki\/(.+)$/)?.[1] : undefined;
  let decoded = '';
  try {
    decoded = article ? decodeURIComponent(article).replace(/_/g, ' ') : '';
  } catch {}
  return { site, title: decoded };
}
