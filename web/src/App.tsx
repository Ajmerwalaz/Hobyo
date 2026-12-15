import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL;

type Activity = {
  id: number;
  name: string;
  area: string;
  ages: string;
  fee: number;
};

function App() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/activities`)
      .then((response) => response.json())
      .then((data) => setActivities(data))
      .catch(() => setError("Could not reach the backend"));
  }, []);

  return (
    <main>
      <h1>Hobbyo</h1>
      {error && <p>{error}</p>}
      {activities.map((activity) => (
        <div key={activity.id}>
          <h2>{activity.name}</h2>
          <p>
            {activity.area} · Age {activity.ages} · ₹{activity.fee}/month
          </p>
        </div>
      ))}
    </main>
  );
}

export default App;