import { CapabilityCard } from './CapabilityCard.js';
import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Team = { name: string; mascot?: string; members: string[] };

export default function Teams() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ teams: Team[] }>('/api/teams')
      .then((data) => setTeams(data.teams))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load teams'));
  }, []);

  return (
    <CapabilityCard title="Teams" description="Manage teams and members." loading={teams === null && !error}>
      {error && <p role="alert">Unable to load teams: {error}</p>}
      {!error && teams && teams.length === 0 && <p>No teams found.</p>}
      {!error && teams && teams.length > 0 && (
        <ul className="list-group">
          {teams.map((team, index) => (
            <li className="list-group-item" key={`${team.name}-${index}`}>
              {team.name}{team.mascot ? ` - ${team.mascot}` : ''} ({team.members.length} members)
            </li>
          ))}
        </ul>
      )}
    </CapabilityCard>
  );
}
