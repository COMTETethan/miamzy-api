import { useState, type FormEvent } from 'react';
import { api, decodeJwtPayload } from '../api';
import type { Account, Session } from '../types';
import { ErrorBox, useAction } from './ui';

// Comptes de DÉMONSTRATION créés par le seed (données locales publiques, documentées dans le README).
const DEMO_ACCOUNTS = [
  { email: 'client1@miamzy.fr', label: 'Client 1' },
  { email: 'client2@miamzy.fr', label: 'Client 2' },
  { email: 'livreur1@miamzy.fr', label: 'Livreur 1' },
  { email: 'livreur2@miamzy.fr', label: 'Livreur 2' },
  { email: 'admin@miamzy.fr', label: 'Admin' },
];

export async function openSession(accessToken: string): Promise<Session> {
  const exp = Number(decodeJwtPayload(accessToken)?.exp ?? 0);
  const me = await api<Account>('GET', '/users/me', { token: accessToken });
  return { token: accessToken, expiresAt: exp * 1000, account: me.data };
}

export function AuthScreen({ onLogin, notice }: { onLogin: (session: Session) => void; notice: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const { busy, error, run } = useAction();

  async function login(e: FormEvent) {
    e.preventDefault();
    const session = await run(async () => {
      const { data } = await api<{ accessToken: string }>('POST', '/auth/login', { token: null, body: { email, password } });
      return openSession(data.accessToken);
    });
    setPassword(''); // le mot de passe ne reste pas en mémoire après l'envoi
    if (session) onLogin(session);
  }

  async function register(e: FormEvent) {
    e.preventDefault();
    const created = await run(() => api('POST', '/auth/register', { token: null, body: { firstName, lastName, email, phone, password } }));
    if (created) {
      setMode('login');
      setPassword('');
    }
  }

  return (
    <div className="auth">
      <div className="auth-brand">
        <div className="logo">
          miam<span>zy</span>
        </div>
        <p>Console de test de l'API — bloc 2, « Attaquer, puis sécuriser ».</p>
        <ul className="auth-points">
          <li>Jeton gardé en mémoire uniquement (perdu en rechargeant la page, c'est voulu)</li>
          <li>Même origine que l'API (proxy), politique CSP stricte</li>
          <li>Chaque appel apparaît dans le journal, sans jeton ni mot de passe</li>
        </ul>
      </div>

      <div className="card auth-card">
        <div className="tabs tabs-small" role="tablist">
          <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
            Connexion
          </button>
          <button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
            Inscription
          </button>
        </div>
        {notice && <div className="alert alert-info">{notice}</div>}

        {mode === 'login' ? (
          <form onSubmit={login} className="form">
            <label>
              E-mail
              <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Mot de passe
              <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Connexion…' : 'Se connecter'}
            </button>
            <ErrorBox error={error} />
            <div className="demo">
              <span>Comptes de démo (mot de passe <code>Miamzy-Demo-2026</code>) :</span>
              <div className="chips">
                {DEMO_ACCOUNTS.map((a) => (
                  <button type="button" key={a.email} className="chip" onClick={() => setEmail(a.email)}>
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={register} className="form">
            <div className="row">
              <label>
                Prénom
                <input required maxLength={100} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </label>
              <label>
                Nom
                <input required maxLength={100} value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </label>
            </div>
            <label>
              E-mail
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Téléphone
              <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+33 6 12 34 56 78" />
            </label>
            <label>
              Mot de passe (12 caractères minimum)
              <input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button className="btn btn-primary" disabled={busy}>
              Créer mon compte client
            </button>
            <ErrorBox error={error} />
          </form>
        )}
      </div>
    </div>
  );
}
