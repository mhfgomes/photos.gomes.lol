interface ClerkBrowser {
  load(options?: { ui?: { ClerkUI: unknown } }): Promise<void>;
  mountSignIn(element: HTMLElement, options: {
    routing: 'path'; path: string; forceRedirectUrl: string; signUpForceRedirectUrl: string; appearance?: unknown;
  }): void;
  unmountSignIn?(element: HTMLElement): void;
  signOut(options: { redirectUrl: string }): Promise<void>;
}

const browser = window as Window & { Clerk?: ClerkBrowser; __internal_ClerkUICtor?: unknown };
let clerkReady: Promise<ClerkBrowser> | undefined;

function loadScript(src: string, publishableKey?: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    if (publishableKey) script.dataset.clerkPublishableKey = publishableKey;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Clerk script did not load'));
    document.head.appendChild(script);
  });
}

async function loadClerk(frontend: string, publishableKey: string, signIn: boolean) {
  if (signIn) await loadScript(`${frontend}/npm/@clerk/ui@1/dist/ui.browser.js`);
  await loadScript(`${frontend}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, publishableKey);
  const clerk = browser.Clerk;
  if (!clerk) throw new Error('Clerk did not initialize');
  await clerk.load(signIn ? { ui: { ClerkUI: browser.__internal_ClerkUICtor } } : undefined);
  return clerk;
}

/** Cores, letra e cantos do painel, lidos do tema atual, para o formulário do Clerk não destoar. */
function appearance() {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  const ink = token('--ink');
  const quiet = token('--quiet');
  const card = token('--card');
  return {
    variables: {
      colorPrimary: ink, colorPrimaryForeground: token('--paper'), colorDanger: token('--danger'), colorSuccess: token('--published'),
      colorBackground: card, colorForeground: ink, colorMutedForeground: quiet, colorNeutral: ink, colorBorder: token('--rule'),
      colorInput: token('--paper'), colorInputForeground: ink, colorRing: ink, colorShadow: 'transparent',
      // Nomes anteriores das mesmas variáveis, para versões do Clerk que ainda os usam.
      colorText: ink, colorTextSecondary: quiet, colorInputBackground: token('--paper'), colorInputText: ink,
      fontFamily: css.fontFamily, fontSize: '15px', borderRadius: token('--radius') || '0.25rem',
    },
    elements: {
      cardBox: { boxShadow: 'none', border: `1px solid ${token('--rule')}`, width: '100%' },
      rootBox: { width: '100%' },
    },
  };
}

async function setupClerk() {
  const root = document.querySelector<HTMLElement>('[data-clerk-client]');
  const { frontend, publishableKey, returnTo } = root?.dataset ?? {};
  if (!root || !frontend || !publishableKey || root.dataset.initialized) return;
  root.dataset.initialized = 'true';
  const signIn = root.querySelector<HTMLElement>('[data-clerk-sign-in]');
  const status = root.querySelector<HTMLElement>('[data-clerk-status]');
  try {
    clerkReady ??= loadClerk(frontend, publishableKey, Boolean(signIn));
    const clerk = await clerkReady;
    if (!root.isConnected) return;
    if (signIn) {
      const redirect = returnTo || '/admin';
      const mount = () => clerk.mountSignIn(signIn, {
        routing: 'path', path: '/admin/entrar', forceRedirectUrl: redirect, signUpForceRedirectUrl: redirect, appearance: appearance(),
      });
      mount();
      // Mudar de tema volta a montar o formulário com as cores novas.
      let dark = document.documentElement.classList.contains('dark');
      const observer = new MutationObserver(() => {
        const now = document.documentElement.classList.contains('dark');
        if (now === dark) return;
        dark = now;
        if (!signIn.isConnected || !clerk.unmountSignIn) return observer.disconnect();
        clerk.unmountSignIn(signIn);
        mount();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    if (status) status.hidden = true;
    document.querySelectorAll<HTMLButtonElement>('[data-clerk-sign-out]').forEach((button) => {
      button.disabled = false;
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await clerk.signOut({ redirectUrl: '/admin/entrar' });
        } catch {
          button.disabled = false;
          if (status) {
            status.textContent = 'Não foi possível terminar a sessão. Tenta novamente.';
            status.hidden = false;
          }
        }
      });
    });
  } catch {
    clerkReady = undefined;
    if (status) {
      status.textContent = 'Não foi possível carregar o início de sessão. Recarrega a página para tentar novamente.';
      status.hidden = false;
    }
  }
}

document.addEventListener('astro:page-load', () => void setupClerk());
void setupClerk();
