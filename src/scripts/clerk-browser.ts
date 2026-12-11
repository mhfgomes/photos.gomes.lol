interface ClerkBrowser {
  load(options?: { ui?: { ClerkUI: unknown } }): Promise<void>;
  mountSignIn(element: HTMLElement, options: {
    routing: 'path'; path: string; forceRedirectUrl: string; signUpForceRedirectUrl: string;
  }): void;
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
      clerk.mountSignIn(signIn, {
        routing: 'path', path: '/admin/entrar', forceRedirectUrl: redirect, signUpForceRedirectUrl: redirect,
      });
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
