import { useState } from 'react';
import { ApiError, api, dateTime } from '../api';
import type { Account } from '../types';
import { Card, ErrorBox, useAction } from './ui';

interface Position {
  courierId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  updatedAt: string;
}

/** Livreur : envoyer sa position (comme son téléphone toutes les 5 s) et voir la limite PAR LIVREUR à l'œuvre. */
export function CourierPositionPanel({ account }: { account: Account }) {
  const [latitude, setLatitude] = useState('45.7640');
  const [longitude, setLongitude] = useState('4.8357');
  const [position, setPosition] = useState<Position | null>(null);
  const [burst, setBurst] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const path = `/couriers/${account.courierId}/position`;

  if (!account.courierId) return <Card title="Ma position">Ce compte n'a pas de fiche livreur.</Card>;

  const body = () => ({ latitude: Number(latitude), longitude: Number(longitude), accuracyMeters: 10 });

  async function send() {
    const res = await run(() => api<Position>('PUT', path, { body: body() }));
    if (res) setPosition(res.data);
  }

  async function read() {
    const res = await run(() => api<Position>('GET', path));
    if (res) setPosition(res.data);
  }

  /** Simule un téléphone qui s'emballe : 25 envois d'affilée. Au-delà de 20 par minute, l'API répond 429. */
  async function spam() {
    const counts: Record<number, number> = {};
    for (let i = 0; i < 25; i++) {
      try {
        await api('PUT', path, { body: body() });
        counts[200] = (counts[200] ?? 0) + 1;
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        counts[status] = (counts[status] ?? 0) + 1;
      }
    }
    setBurst(Object.entries(counts).map(([status, n]) => `${n} × ${status}`).join(', '));
  }

  function fillFromBrowser() {
    navigator.geolocation?.getCurrentPosition((p) => {
      setLatitude(p.coords.latitude.toFixed(5));
      setLongitude(p.coords.longitude.toFixed(5));
    });
  }

  return (
    <div className="split">
      <Card title="Envoyer ma position">
        <div className="row">
          <label>
            Latitude
            <input inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
          </label>
          <label>
            Longitude
            <input inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
          </label>
        </div>
        <div className="actions">
          <button className="btn btn-primary" disabled={busy} onClick={() => void send()}>
            Envoyer
          </button>
          <button className="btn btn-ghost" onClick={fillFromBrowser}>
            Position du navigateur
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => void read()}>
            Relire
          </button>
        </div>
        <ErrorBox error={error} />
        {position && (
          <dl className="kv">
            <dt>Position</dt>
            <dd>
              {position.latitude}, {position.longitude}
            </dd>
            <dt>Reçue par le serveur</dt>
            <dd>{dateTime(position.updatedAt)}</dd>
          </dl>
        )}
      </Card>
      <Card title="Téléphone qui s'emballe">
        <p>Envoie 25 positions d'affilée. La limite est de 20 par minute et par livreur : les suivantes reçoivent 429, sans gêner les autres livreurs.</p>
        <button className="btn btn-danger" onClick={() => void spam()}>
          Envoyer 25 positions
        </button>
        {burst && <div className="alert alert-info">Résultat : {burst}</div>}
      </Card>
    </div>
  );
}
