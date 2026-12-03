import { useEffect, useState } from 'react';
import { Button, Seg } from '../components/ui';
import { clearHistory, profileStore, setSettings, settingsStore, useStore, type Profile } from '../lib/store';

/** Settings: language, reduce motion, tutor connection, clear history, credits. */
export default function Settings() {
  const s = useStore(settingsStore);
  const profile = useStore(profileStore);
  const [live, setLive] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { // any failure means demo mode
    fetch('/api/health').then((r) => r.json()).then((h) => setLive(!!h.live), () => setLive(false));
  }, []);
  return (
    <div className="tab-page narrow">
      <h1>Settings</h1>
      {profile && (
        <section className="profile-edit" aria-label="Profile">
          <h2>Profile</h2>
          <label className="field">Name<input value={profile.name} onChange={(e) => profileStore.set({ ...profile, name: e.target.value })} /></label>
          <div className="field">Class <Seg small label="Class" value={profile.class} onChange={(v) => profileStore.set({ ...profile, class: v })} options={[{ value: '9', label: '9' }, { value: '10', label: '10' }]} /></div>
          <label className="field">Board<select value={profile.board} onChange={(e) => profileStore.set({ ...profile, board: e.target.value as Profile['board'] })}><option>CBSE</option><option>ICSE</option><option>State board</option></select></label>
        </section>
      )}
      <div className="field">Language
        <Seg small label="Language" value={s.language} onChange={(v) => { setSettings({ language: v }); if (profile) profileStore.set({ ...profile, language: v }); }} options={[{ value: 'english', label: 'English' }, { value: 'hinglish', label: 'Hinglish' }]} />
      </div>
      <div className="field">Reduce motion
        <Seg small label="Reduce motion" value={s.reduceMotion ? 'on' : 'off'} onChange={(v) => setSettings({ reduceMotion: v === 'on' })} options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]} />
      </div>
      <div className="field">Tutor connection
        <span className={`conn ${live ? 'live' : ''}`}>{live === null ? 'Checking…' : live ? 'Live tutor connected' : 'Demo mode — scripted replies'}</span>
      </div>
      <div className="field">Your history
        {confirm
          ? <span className="row"><Button variant="dark" size="small" onClick={() => { clearHistory(); setConfirm(false); }} label="Yes, clear it">Yes, clear it</Button><Button size="small" onClick={() => setConfirm(false)}>Keep it</Button></span>
          : <Button size="small" onClick={() => setConfirm(true)} label="Clear my history">Clear my history</Button>}
      </div>
      <p className="credits">Interactions inspired by Design Quiz by Caffè Design. Brand from Fink Brand Identity by Alena Orlova for Geex Arts (free to use). Maths by KaTeX.</p>
    </div>
  );
}

