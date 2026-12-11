import { useEffect, useState } from 'react';
import { onSessionInvalid, setSessionToken } from './api';
import { ApiJournal } from './components/ApiJournal';
import { AuthScreen } from './components/Auth';
import { CourierPositionPanel } from './components/CourierPosition';
import { OrderComposer } from './components/OrderComposer';
import { OrdersPanel } from './components/Orders';
import { PartnerTokensPanel } from './components/PartnerTokens';
import { ProfilePanel } from './components/Profile';
import { SecurityLab } from './components/SecurityLab';
import { ROLE_LABEL, type Role, type Session } from './types';

type Tab = { id: string; label: string };

const TABS: Record<Role, Tab[]> = {
  CLIENT: [
    { id: 'order', label: 'Commander' },
    { id: 'orders', label: 'Mes commandes' },
    { id: 'profile', label: 'Mon profil' },
    { id: 'lab', label: 'Labo sécurité' },
  ],
  COURIER: [
    { id: 'orders', label: 'Mes livraisons' },
    { id: 'position', label: 'Ma position' },
    { id: 'profile', label: 'Mon profil' },
    { id: 'lab', label: 'Labo sécurité' },
  ],
  ADMIN: [
    { id: 'admin-orders', label: 'Toutes les commandes' },
    { id: 'partners', label: 'Jetons partenaires' },
    { id: 'profile', label: 'Mon profil' },
    { id: 'lab', label: 'Labo sécurité' },
  ],
};

/** Compte à rebours jusqu'à l'expiration du jeton (15 min), pour voir la reconnexion obligatoire. */
function useRemaining(expiresAt: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.round((expiresAt - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    onSessionInvalid((reason) => {
      setSessionToken(null);
      setSession(null);
      setNotice(`Session terminée : ${reason}`);
    });
  }, []);

  function login(next: Session) {
    setSessionToken(next.token);
    setSession(next);
    setNotice(null);
  }

  function logout() {
    setSessionToken(null); // le jeton est oublié : il n'était nulle part ailleurs qu'en mémoire
    setSession(null);
    setNotice('Déconnecté.');
  }

  return session ? <Shell session={session} onLogout={logout} onSession={setSession} /> : <AuthScreen onLogin={login} notice={notice} />;
}

function Shell({ session, onLogout, onSession }: { session: Session; onLogout: () => void; onSession: (s: Session) => void }) {
  const tabs = TABS[session.account.role];
  const [tab, setTab] = useState(tabs[0]!.id);
  const [ordersVersion, setOrdersVersion] = useState(0);
  const remaining = useRemaining(session.expiresAt);
  const role = session.account.role;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="logo">
          miam<span>zy</span>
        </div>
        <nav className="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="who">
          <span className={`badge badge-role-${role.toLowerCase()}`}>{ROLE_LABEL[role]}</span>
          <span>
            {session.account.firstName} {session.account.lastName}
          </span>
          <span className="muted small" title="Durée de vie restante du jeton">
            jeton : {remaining}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={onLogout}>
            Déconnexion
          </button>
        </div>
      </header>
      <div className="layout">
        <main>
          {tab === 'order' && <OrderComposer onOrdered={() => setOrdersVersion((v) => v + 1)} />}
          {tab === 'orders' && <OrdersPanel key={ordersVersion} role={role} source="/orders" title={role === 'COURIER' ? 'Commandes que je livre' : 'Mes commandes'} />}
          {tab === 'admin-orders' && <OrdersPanel role={role} source="/admin/orders" title="Toutes les commandes (route admin)" />}
          {tab === 'position' && <CourierPositionPanel account={session.account} />}
          {tab === 'partners' && <PartnerTokensPanel />}
          {tab === 'profile' && <ProfilePanel account={session.account} onUpdated={(account) => onSession({ ...session, account })} />}
          {tab === 'lab' && <SecurityLab session={session} />}
        </main>
        <ApiJournal />
      </div>
    </div>
  );
}
