import { lazy, Suspense, type ComponentProps, type ComponentType, type ReactNode } from 'react';
import type { AdminLoginView as LoginComponent } from './AdminLoginView';
import type { AdminPanel as PanelComponent } from './AdminPanel';

function LoadFailed(): ReactNode {
  return (
    <div role="alert" className="p-10 text-center text-sm text-slate-200">
      <p>The admin page could not be loaded.</p>
      <button type="button" className="mt-3 underline" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}

// A failed download (for example after a new deployment) shows a reload button, not a blank page
function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>) {
  const Screen = lazy(() =>
    load()
      .then((component) => ({ default: component }))
      .catch(() => ({ default: LoadFailed as unknown as ComponentType<P> }))
  ) as unknown as ComponentType<P>;
  return function LazyScreen(props: P) {
    return (
      <Suspense
        fallback={<div role="status" className="p-10 text-center text-sm text-slate-300">Loading admin...</div>}
      >
        <Screen {...props} />
      </Suspense>
    );
  };
}

export const AdminPanel = lazyScreen<ComponentProps<typeof PanelComponent>>(() =>
  import('./AdminPanel').then((m) => m.AdminPanel)
);
export const AdminLoginView = lazyScreen<ComponentProps<typeof LoginComponent>>(() =>
  import('./AdminLoginView').then((m) => m.AdminLoginView)
);
