import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

export function GameClient({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>;
}

export function mountGameClient(container: Element, game: ReactNode) {
  const root = createRoot(container);
  root.render(<GameClient>{game}</GameClient>);
  return root;
}
