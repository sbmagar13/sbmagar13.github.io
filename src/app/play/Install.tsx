'use client';

import { useEffect, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './play.module.css';

// "Add to your phone": shows the browser's own install prompt where there
// is one (Chromium), explains the Share sheet route on iOS, and says
// nothing once the site is already installed or on a desktop without the
// prompt. The games work offline either way; this is about the icon.
interface BeforeInstall extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function Install() {
  const [prompt, setPrompt] = useState<BeforeInstall | null>(null);
  const [ios, setIos] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (apple && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua)) setIos(true);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstall);
    };
    const onInstalled = () => {
      setDone(true);
      setPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (done) return <p className={styles.install}>Installed. The games are on your home screen and work offline.</p>;
  if (prompt) {
    return (
      <p className={styles.install}>
        <button
          type="button"
          className={shared.btn}
          onClick={async () => {
            await prompt.prompt();
            const { outcome } = await prompt.userChoice;
            if (outcome === 'accepted') setDone(true);
            setPrompt(null);
          }}
        >
          Add to your phone
        </button>
        <span className={styles.installNote}>An icon on the home screen, and the games keep working offline.</span>
      </p>
    );
  }
  if (ios) {
    return (
      <p className={styles.install}>
        <span className={styles.installNote}>
          On an iPhone, Share then Add to Home Screen gives this an icon, and the games keep working offline.
        </span>
      </p>
    );
  }
  // Nothing to offer here: keep the line's height so nothing below moves
  // when the browser's prompt does arrive.
  return <p className={styles.install} aria-hidden="true" />;
}
