import { useState, type FormEvent } from 'react';
import { api, dateTime } from '../api';
import { ROLE_LABEL, type Account } from '../types';
import { Card, ErrorBox, useAction } from './ui';

export function ProfilePanel({ account, onUpdated }: { account: Account; onUpdated: (account: Account) => void }) {
  const [firstName, setFirstName] = useState(account.firstName);
  const [lastName, setLastName] = useState(account.lastName);
  const [phone, setPhone] = useState(account.phone);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    // Seuls les champs modifiables sont envoyés. (Le « Labo sécurité » montre ce qui se passe si on envoie un rôle.)
    const res = await run(() => api<Account>('PATCH', '/users/me', { body: { firstName, lastName, phone } }));
    if (res) {
      onUpdated(res.data);
      setSaved(true);
    }
  }

  return (
    <div className="split">
      <Card title="Mon compte">
        <dl className="kv">
          <dt>E-mail</dt>
          <dd>{account.email}</dd>
          <dt>Rôle</dt>
          <dd>{ROLE_LABEL[account.role]}</dd>
          <dt>Membre depuis</dt>
          <dd>{dateTime(account.createdAt)}</dd>
          <dt>Identifiant</dt>
          <dd className="small">{account.id}</dd>
          {account.courierId && (
            <>
              <dt>Fiche livreur</dt>
              <dd className="small">{account.courierId}</dd>
            </>
          )}
        </dl>
      </Card>
      <Card title="Modifier mon profil">
        <form onSubmit={save} className="form">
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
            Téléphone
            <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Enregistrer
          </button>
          <ErrorBox error={error} />
          {saved && <div className="alert alert-success">Profil enregistré.</div>}
        </form>
      </Card>
    </div>
  );
}
