import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../config";
import axios from "axios";

function AdminDashboard() {
  const [meetings, setMeetings] = useState([]);
  const [title, setTitle] = useState("");
  const navigate = useNavigate();

  // Fetch all meetings
  useEffect(() => {
    axios.get(`${API_BASE_URL}/api/meetings/`, { withCredentials: true })
      .then(res => setMeetings(res.data))
      .catch(err => {
        console.error("Admin fetch error:", err);
        if (err.response?.status === 401) navigate("/login");
      });
  }, [navigate]);

  // Create meeting
  const createMeeting = () => {
    if (!title) return alert("Title required");

    const roomId = Math.random().toString(36).substring(2, 8);
    const body = {
      title: title,
      room_id: roomId,
      start_time: new Date().toISOString()
    };

    axios.post(`${API_BASE_URL}/api/meetings/`, body, { withCredentials: true })
      .then(res => {
        setMeetings([...meetings, res.data]);
        setTitle("");
      })
      .catch(err => console.error("Admin create error:", err));
  };

  return (
    <div style={{ padding: "20px" }}>
      <h2>Admin Dashboard</h2>

      {/* Create Meeting */}
      <input
        type="text"
        placeholder="Meeting Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <button onClick={createMeeting}>Create Meeting</button>

      <hr />

      {/* Meetings List */}
      <h3>Meetings</h3>
      {meetings.map(meeting => (
        <div key={meeting.id} style={{ marginBottom: "10px" }}>
          <b>{meeting.title}</b> – {meeting.room_id}
          <button
            style={{ marginLeft: "11px" }}
            onClick={() => navigate(`/meeting/${meeting.room_id}`)}
          >
            Join
          </button>
        </div>
      ))}
    </div>
  );
}

export default AdminDashboard;
