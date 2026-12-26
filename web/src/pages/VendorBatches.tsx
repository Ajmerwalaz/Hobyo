import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type Slot = { weekday: number; start_time: string; end_time: string };

type Batch = {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  capacity: number;
  admission_mode: string;
  instructor: string | null;
  status: string;
  slots: Slot[];
  active_count: number;
  waitlist_count: number;
  seats_left: number;
  state: string;
};

type Student = {
  enrollment_id: number;
  child_name: string;
  approx_age: number;
  status: string;
};

type FormState = {
  name: string;
  start_date: string;
  end_date: string;
  capacity: string;
  admission_mode: string;
  instructor: string;
  slots: Slot[];
};

const newSlot = (): Slot => ({ weekday: 5, start_time: "17:00", end_time: "18:00" });

const emptyForm = (): FormState => ({
  name: "",
  start_date: "",
  end_date: "",
  capacity: "10",
  admission_mode: "open",
  instructor: "",
  slots: [newSlot()],
});

const modeText: Record<string, string> = {
  open: "Open: new students can join any time until it is full",
  until_start: "Until the batch starts: new students can join only before the start date",
  paused: "Paused: no new students",
};

const stateText: Record<string, string> = {
  upcoming: "Starts soon",
  running: "Running",
  completed: "Finished",
  cancelled: "Cancelled",
};

function scheduleText(slots: Slot[]) {
  return slots
    .map((s) => `${weekdays[s.weekday].slice(0, 3)} ${s.start_time.slice(0, 5)}-${s.end_time.slice(0, 5)}`)
    .join(", ");
}

export default function VendorBatches() {
  const { activityId } = useParams();
  const { token, readOnly } = useAuth();
  const [activityName, setActivityName] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Record<number, Student[]>>({});
  const [form, setForm] = useState<FormState>(emptyForm());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    const auth = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API_URL}/vendor/activities/${activityId}/batches`, { headers: auth }).then((r) =>
        r.ok ? r.json() : Promise.reject()
      ),
      fetch(`${API_URL}/vendor/activities`, { headers: auth }).then((r) =>
        r.ok ? r.json() : []
      ),
    ])
      .then(([batchData, activityData]) => {
        if (ignore) return;
        setBatches(batchData);
        const found = (activityData as { id: number; name: string }[]).find(
          (a) => String(a.id) === activityId
        );
        setActivityName(found?.name ?? "");
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load the batches");
      });
    return () => {
      ignore = true;
    };
  }, [token, activityId, reload]);

  async function call(method: string, path: string, body?: object) {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const detail = data?.detail;
      setMessage(
        typeof detail === "string" ? detail : "Please check the details and try again"
      );
      return false;
    }
    setReload((n) => n + 1);
    return true;
  }

  function startEdit(batch: Batch) {
    setEditingId(batch.id);
    setForm({
      name: batch.name,
      start_date: batch.start_date,
      end_date: batch.end_date,
      capacity: String(batch.capacity),
      admission_mode: batch.admission_mode,
      instructor: batch.instructor ?? "",
      slots: batch.slots.map((s) => ({
        weekday: s.weekday,
        start_time: s.start_time.slice(0, 5),
        end_time: s.end_time.slice(0, 5),
      })),
    });
    setMessage("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
  }

  function updateSlot(index: number, change: Partial<Slot>) {
    setForm({
      ...form,
      slots: form.slots.map((s, i) => (i === index ? { ...s, ...change } : s)),
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const body = {
      name: form.name,
      start_date: form.start_date,
      end_date: form.end_date,
      capacity: Number(form.capacity),
      admission_mode: form.admission_mode,
      instructor: form.instructor || null,
      slots: form.slots,
    };
    const ok =
      editingId === null
        ? await call("POST", `/vendor/activities/${activityId}/batches`, body)
        : await call("PUT", `/vendor/batches/${editingId}`, body);
    if (ok) {
      setMessage(editingId === null ? "Batch added" : "Batch saved");
      cancelEdit();
    }
  }

  async function toggleStudents(batch: Batch) {
    if (students[batch.id]) {
      const { [batch.id]: _removed, ...rest } = students;
      setStudents(rest);
      return;
    }
    const response = await fetch(`${API_URL}/vendor/batches/${batch.id}/students`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) setStudents({ ...students, [batch.id]: await response.json() });
  }

  async function removeStudent(batch: Batch, student: Student) {
    if (!window.confirm(`Remove ${student.child_name} from this batch?`)) return;
    if (await call("POST", `/vendor/enrollments/${student.enrollment_id}/remove`)) {
      const { [batch.id]: _removed, ...rest } = students;
      setStudents(rest);
    }
  }

  function cancelBatch(batch: Batch) {
    if (window.confirm(`Cancel "${batch.name}"? All students lose their place.`)) {
      call("POST", `/vendor/batches/${batch.id}/cancel`);
    }
  }

  function deleteBatch(batch: Batch) {
    if (window.confirm(`Delete "${batch.name}"?`)) call("DELETE", `/vendor/batches/${batch.id}`);
  }

  return (
    <section>
      <p>
        <Link className="button" to="/vendor">Back to my activities</Link>
      </p>
      <h2>Batches{activityName && `: ${activityName}`}</h2>
      {message && <p>{message}</p>}
      {batches.length === 0 && <p>No batches yet. Add your first one below.</p>}

      {batches.map((batch) => (
        <div key={batch.id} className="card">
          <h3>
            {batch.name}
            <span className={`badge badge-${batch.state}`}>{stateText[batch.state] ?? batch.state}</span>
          </h3>
          <p>
            {batch.start_date} to {batch.end_date} · {scheduleText(batch.slots)}
            {batch.instructor && ` · ${batch.instructor}`}
          </p>
          <p>
            {batch.active_count} of {batch.capacity} places taken · {batch.waitlist_count} waiting
          </p>
          {batch.status === "active" && batch.state !== "completed" && (
            <p>
              New students:{" "}
              <select
                className="auto"
                value={batch.admission_mode}
                disabled={readOnly}
                onChange={(e) =>
                  call("POST", `/vendor/batches/${batch.id}/admission`, { mode: e.target.value })
                }
              >
                {Object.entries(modeText).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </p>
          )}
          <button onClick={() => toggleStudents(batch)}>
            {students[batch.id] ? "Hide students" : "Show students"}
          </button>{" "}
          {batch.status === "active" && <button onClick={() => startEdit(batch)}>Edit</button>}{" "}
          {batch.status === "active" && (
            <button className="danger" disabled={readOnly} onClick={() => cancelBatch(batch)}>
              Cancel batch
            </button>
          )}{" "}
          <button className="danger" disabled={readOnly} onClick={() => deleteBatch(batch)}>
            Delete
          </button>

          {students[batch.id] && (
            <ul>
              {students[batch.id].length === 0 && <li>No students yet.</li>}
              {students[batch.id].map((s) => (
                <li key={s.enrollment_id}>
                  {s.child_name}, about {s.approx_age} years old
                  {s.status === "waitlisted" && " (waiting)"}{" "}
                  <button className="danger" disabled={readOnly} onClick={() => removeStudent(batch, s)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}

      <h2>{editingId === null ? "Add a batch" : "Edit batch"}</h2>
      <form onSubmit={handleSubmit}>
        <input
          placeholder="Batch name, for example Saturday evening"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <label>
          Starts <input type="date" required value={form.start_date}
            onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
        </label>
        <label>
          Ends <input type="date" required value={form.end_date}
            onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
        </label>
        <label>
          Number of places
          <input
            type="number"
            required
            min={1}
            max={200}
            value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: e.target.value })}
          />
        </label>
        <input
          placeholder="Teacher (optional)"
          value={form.instructor}
          onChange={(e) => setForm({ ...form, instructor: e.target.value })}
        />
        <select
          value={form.admission_mode}
          onChange={(e) => setForm({ ...form, admission_mode: e.target.value })}
        >
          {Object.entries(modeText).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <h3>Weekly class times</h3>
        {form.slots.map((slot, index) => (
          <p key={index} className="slot-row">
            <select
              value={slot.weekday}
              onChange={(e) => updateSlot(index, { weekday: Number(e.target.value) })}
            >
              {weekdays.map((name, day) => (
                <option key={day} value={day}>
                  {name}
                </option>
              ))}
            </select>{" "}
            <input type="time" required value={slot.start_time}
              onChange={(e) => updateSlot(index, { start_time: e.target.value })} />{" "}
            to{" "}
            <input type="time" required value={slot.end_time}
              onChange={(e) => updateSlot(index, { end_time: e.target.value })} />{" "}
            {form.slots.length > 1 && (
              <button
                type="button"
                onClick={() => setForm({ ...form, slots: form.slots.filter((_, i) => i !== index) })}
              >
                Remove time
              </button>
            )}
          </p>
        ))}
        <button type="button" onClick={() => setForm({ ...form, slots: [...form.slots, newSlot()] })}>
          Add another time
        </button>

        <p>
          <button type="submit" disabled={readOnly}>
            {editingId === null ? "Add batch" : "Save batch"}
          </button>{" "}
          {editingId !== null && (
            <button type="button" onClick={cancelEdit}>
              Cancel
            </button>
          )}
        </p>
        {readOnly && <p>Preview mode: saving is switched off.</p>}
      </form>
    </section>
  );
}
