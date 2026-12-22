import { CapabilityCard } from './CapabilityCard.js';
import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Workout = { title: string; reason: string; focus?: string };

export default function Workouts() {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ suggestions: Workout[] }>(`/api/workouts/suggestions/${encodeURIComponent('mona@example.com')}`)
      .then((data) => setWorkouts(data.suggestions))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load workout suggestions'));
  }, []);

  return (
    <CapabilityCard title="Workout suggestions" description="Recommend workouts from activity patterns." loading={workouts === null && !error}>
      {error && <p role="alert">Unable to load workout suggestions: {error}</p>}
      {!error && workouts && workouts.length === 0 && <p>No workout suggestions found.</p>}
      {!error && workouts && workouts.length > 0 && (
        <ul className="list-group">
          {workouts.map((workout, index) => (
            <li className="list-group-item" key={`${workout.title}-${index}`}>
              <strong>{workout.title}</strong>
              {workout.reason && <span>: {workout.reason}</span>}
            </li>
          ))}
        </ul>
      )}
    </CapabilityCard>
  );
}
