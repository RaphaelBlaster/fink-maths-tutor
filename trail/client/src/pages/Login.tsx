import { useState } from 'react';
import { Button, Grid, Reveal, Seg, go } from '../components/ui';
import { Wordmark, AppIcon } from '../components/brand';
import { profileStore, setSettings, settingsStore, type Profile } from '../lib/store';

type Errs = Partial<Record<'name' | 'email' | 'password', string>>;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Local demo sign-in. Only the profile is saved (never the password); any password of 8+ characters works. */
export default function Login({ next }: { next?: string }) {
  const [tab, setTab] = useState<'in' | 'up'>('up');
  const [guest, setGuest] = useState(false);
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [cls, setCls] = useState<'9' | '10'>('10');
  const [board, setBoard] = useState<Profile['board']>('CBSE');
  const [language, setLanguage] = useState<Profile['language']>(settingsStore.get().language);
  const [errs, setErrs] = useState<Errs>({});
  const [tried, setTried] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [forgot, setForgot] = useState(false);

  const validate = (): Errs => {
    const e: Errs = {};
    if ((tab === 'up' || guest) && !name.trim()) e.name = guest ? 'Tell us your first name.' : 'Enter your name.';
    if (!guest) {
      if (!emailOk(email)) e.email = 'Enter an email like name@example.com.';
      if (password.length < 8) e.password = 'Use at least 8 characters.';
    }
    return e;
  };
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault(); setTried(true);
    const e = validate(); setErrs(e);
    if (Object.keys(e).length) return;
    setWaiting(true);
    window.setTimeout(() => {
      const nm = guest || tab === 'up' ? name.trim() : email.split('@')[0];
      profileStore.set({ name: nm, email: guest ? '' : email.trim(), class: cls, board, language });
      setSettings({ language });
      go(next && next.startsWith('#/app') ? next : '#/app');
    }, 700);
  };
  const live = (f: () => void) => { f(); if (tried) setTimeout(() => setErrs(validate()), 0); };
  const field = (id: keyof Errs, label: string, input: React.ReactNode) => (
    <div className="field">
      <label htmlFor={`f-${id}`}>{label}</label>{input}
      {errs[id] && <p className="field-err" id={`e-${id}`} role="alert">{errs[id]}</p>}
    </div>
  );
  const attrs = (id: keyof Errs) => ({ id: `f-${id}`, 'aria-invalid': !!errs[id], 'aria-describedby': errs[id] ? `e-${id}` : undefined });

  return (
    <div className="login-page"><Grid />
      <a className="login-logo" href="#/" aria-label="Fink home"><AppIcon size={36} /><Wordmark size={30} /></a>
      <Reveal className="login-card flat" title={guest ? 'Continue as guest' : tab === 'up' ? 'Create your account' : 'Welcome back'}>
        <form onSubmit={submit} noValidate>
          {!guest && <Seg label="Account" value={tab} onChange={(v) => { setTab(v); setErrs({}); setTried(false); }} options={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'Create account' }]} />}
          {(tab === 'up' || guest) && field('name', guest ? 'First name' : 'Name', <input {...attrs('name')} autoComplete="given-name" value={name} onChange={(e) => live(() => setName(e.target.value))} />)}
          {!guest && field('email', 'Email', <input {...attrs('email')} type="email" autoComplete="email" value={email} onChange={(e) => live(() => setEmail(e.target.value))} />)}
          {!guest && field('password', 'Password', (
            <span className="pw">
              <input {...attrs('password')} type={show ? 'text' : 'password'} autoComplete={tab === 'up' ? 'new-password' : 'current-password'} value={password} onChange={(e) => live(() => setPassword(e.target.value))} />
              <button type="button" className="pw-toggle" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            </span>
          ))}
          {tab === 'up' && !guest && (<>
            <div className="field">Class <Seg small label="Class" value={cls} onChange={setCls} options={[{ value: '9', label: '9' }, { value: '10', label: '10' }]} /></div>
            <div className="field"><label htmlFor="f-board">Board</label>
              <select id="f-board" value={board} onChange={(e) => setBoard(e.target.value as Profile['board'])}><option>CBSE</option><option>ICSE</option><option>State board</option></select></div>
            <div className="field">Language <Seg small label="Language" value={language} onChange={setLanguage} options={[{ value: 'english', label: 'English' }, { value: 'hinglish', label: 'Hinglish' }]} /></div>
          </>)}
          <div className="login-actions">
            <Button variant="primary" type="submit" waiting={waiting} label={guest ? 'Continue' : tab === 'up' ? 'Create account' : 'Sign in'}>{guest ? 'Continue' : tab === 'up' ? 'Create account' : 'Sign in'}</Button>
          </div>
          <div className="login-links">
            {!guest && tab === 'in' && <button type="button" className="linkbtn" onClick={() => setForgot(true)}>Forgot password?</button>}
            <button type="button" className="linkbtn" onClick={() => { setGuest(!guest); setErrs({}); setTried(false); }}>{guest ? 'Back to sign in' : 'Continue as guest'}</button>
          </div>
          {forgot && <p className="note" role="status">Not available in the demo build</p>}
          <p className="note">Demo build: your account stays on this device.</p>
        </form>
      </Reveal>
    </div>
  );
}
