import { useState, useEffect, type FormEvent } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type SiteEvent = {
  id: number;
  title: string;
  poster_url: string | null;
  join_link: string | null;
  description: string;
  status: string;
  created_at: string;
};

export default function SubmitEvent() {
  const { token } = useAuth();
  const [title, setTitle] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [joinLink, setJoinLink] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          poster_url: posterUrl || null,
          join_link: joinLink || null,
          description,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setMessage(typeof errData?.detail === "string" ? errData.detail : "Failed to submit event");
        return;
      }
      setMessage("Event submitted successfully! It will appear on the homepage once approved by an admin.");
      setTitle("");
      setPosterUrl("");
      setJoinLink("");
      setDescription("");
    } catch {
      setMessage("Could not reach the server");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ maxWidth: "600px", margin: "20px auto" }}>
      <h2>Submit New Activity or Community Event</h2>
      <p className="muted">
        Share upcoming workshops, classes, or community events with Hobbyo families. Once approved by our moderation team, it will be highlighted on the homepage.
      </p>

      <div className="card" style={{ marginTop: "16px" }}>
        <form onSubmit={handleSubmit} style={{ border: "none", padding: 0, boxShadow: "none" }}>
          <label>
            Event Title *
            <input
              type="text"
              required
              placeholder="e.g. Summer STEM & Robotics Camp 2026"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Poster Image URL (optional)
            <input
              type="url"
              placeholder="https://example.com/poster.jpg"
              value={posterUrl}
              onChange={(e) => setPosterUrl(e.target.value)}
            />
          </label>
          <label>
            Join / Registration Link (optional)
            <input
              type="url"
              placeholder="https://example.com/register"
              value={joinLink}
              onChange={(e) => setJoinLink(e.target.value)}
            />
          </label>
          <label>
            Detailed Description *
            <textarea
              required
              placeholder="Provide event details, dates, timings, venue, and age group..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Submitting..." : "Submit for Approval"}
            </button>
          </div>
          {message && (
            <p style={{ marginTop: "12px", color: message.includes("successfully") ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
              {message}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}