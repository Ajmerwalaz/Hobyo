import { useState, type FormEvent } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

export default function SubmitEvent() {
  const { token, hasRole } = useAuth();
  const isAdmin = hasRole("admin") || hasRole("super_admin");
  const [title, setTitle] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [joinLink, setJoinLink] = useState("");
  const [description, setDescription] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_URL}/events/upload-poster`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setMessage(typeof errData?.detail === "string" ? errData.detail : "Failed to upload image");
        return;
      }
      const data = await res.json();
      if (data.url) {
        setPosterUrl(data.url);
        setMessage("Poster image uploaded successfully!");
      }
    } catch {
      setMessage("Could not reach the server for image upload");
    } finally {
      setUploadingImage(false);
    }
  }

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
            Poster Image (Optional)
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              disabled={uploadingImage}
              style={{ marginTop: "6px" }}
            />
            {uploadingImage && <span className="muted" style={{ fontSize: "0.85rem" }}>Uploading image...</span>}
            {posterUrl && <span style={{ fontSize: "0.85rem", color: "var(--success)", display: "block", marginTop: "4px" }}>✓ Image uploaded successfully</span>}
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
              {busy ? "Submitting..." : isAdmin ? "Submit for Admin" : "Submit for Approval"}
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