import React, { useState, type ReactNode } from 'react';
import { engineAttribution } from '../../src/engine-attribution.js';

export interface GameHomeScreenProps {
  title: string;
  onPlay: () => void;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function GameHomeScreen({ title, onPlay, children, actions, className }: GameHomeScreenProps) {
  return (
    <main className={className} data-infinite-game-home>
      <h1>{title}</h1>
      {children}
      <div className="infinite-game-home-actions">
        <button type="button" onClick={onPlay}>Play</button>
        {actions}
      </div>
      <footer className="infinite-game-home-credit" data-engine={engineAttribution.package} data-engine-version={engineAttribution.version}>
        <small>
          <a href={engineAttribution.githubUrl} target="_blank" rel="noopener noreferrer">
            {engineAttribution.watermark}
          </a>
        </small>
      </footer>
    </main>
  );
}

export function GameStart({ home, children }: {
  home?: Omit<GameHomeScreenProps, 'onPlay'>;
  children: ReactNode;
}) {
  const [playing, setPlaying] = useState(false);
  return home && !playing
    ? <GameHomeScreen {...home} onPlay={() => setPlaying(true)} />
    : children;
}
