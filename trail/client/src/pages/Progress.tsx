import { BirdK } from '../components/brand';
import { chatsStore, useStore, type Chat } from '../lib/store';

const LEVEL = ['Nudge', 'Hint', 'Smaller step', 'Walk the moves'];
const BADGES = [
  { name: 'Sign detective', skill: 'spot-the-sign', hint: 'Fix a sign slip' },
  { name: 'Back-tracker', skill: 'walk-the-moves', hint: 'Go back to the fork and try another move' },
  { name: 'Identity checker', skill: 'check-identity', hint: 'Test an identity with a number' },
];
/** The three hexagon badges; earned ones are coloured. */
export function Badges({ chats }: { chats: Chat[] }) {
  const earned = (skill: string) => chats.some((c) => c.state === 'solved' && (c.skills.includes(skill) || (skill === 'walk-the-moves' && c.skills.includes('other-routes'))));
  return (
    <div className="badges">
      {BADGES.map((b) => (
        <div key={b.name} className={`badge-item ${earned(b.skill) ? 'earned' : ''}`}>
          <span className="hex" aria-hidden><BirdK size={34} color={earned(b.skill) ? '#fff' : '#9aa7b0'} /></span>
          <b>{b.name}</b><small>{earned(b.skill) ? 'Earned' : b.hint}</small>
        </div>
      ))}
    </div>
  );
}
/** Progress: chats with outcome, help level and broken-step type, plus badges. */
export default function Progress() {
  const chats = useStore(chatsStore);
  return (
    <div className="tab-page">
      <h1>Progress</h1>
      <Badges chats={chats} />
      {chats.length === 0 ? <p className="empty-note">No chats yet. Start one and your progress shows up here.</p> : (
        <table className="ptable">
          <thead><tr><th>Chat</th><th>Outcome</th><th>Help level</th><th>Broken step</th></tr></thead>
          <tbody>{chats.map((c) => (
            <tr key={c.id}>
              <td><a href={`#/app/chat/${c.id}`}>{c.title}</a></td>
              <td><span className={`pill ${c.state === 'solved' ? 'ok' : ''}`}>{c.state}</span></td>
              <td>{c.level >= 0 ? LEVEL[c.level] : 'None yet'}</td>
              <td>{c.skillTitles[0] ?? '—'}</td>
            </tr>))}</tbody>
        </table>
      )}
    </div>
  );
}

