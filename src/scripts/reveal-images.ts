let observer: IntersectionObserver | undefined;

function observeImages(container: Element, activeObserver: IntersectionObserver) {
  for (const image of container.querySelectorAll<HTMLImageElement>('img')) {
    if (image.dataset.revealImage || image.closest('details:not([open])')
      || image.getBoundingClientRect().top < window.innerHeight) continue;
    image.dataset.revealImage = 'pending';
    activeObserver.observe(image);
  }
}

document.addEventListener('astro:before-swap', () => {
  observer?.disconnect();
  observer = undefined;
});

document.addEventListener('toggle', (event) => {
  const section = event.target;
  if (observer && section instanceof HTMLDetailsElement && section.open && section.closest('[data-reveal-images]')) {
    observeImages(section, observer);
  }
}, true);

document.addEventListener('astro:page-load', () => {
  observer?.disconnect();
  observer = undefined;
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const content = document.querySelector('[data-reveal-images]');
  if (!content?.querySelector('img')) return;

  const reveal = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !(target instanceof HTMLImageElement)) continue;
      reveal.unobserve(target);
      if (target.complete) target.dataset.revealImage = 'visible';
      else {
        void target.decode().catch(() => {}).then(() => {
          target.dataset.revealImage = 'visible';
        });
      }
    }
  }, { rootMargin: '0px 0px -24px 0px' });

  observer = reveal;
  observeImages(content, reveal);
});
