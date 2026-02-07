import React, { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config";
import { useNavigate } from "react-router-dom";
import "../styles/Dashboard.css";

export default function Dashboard() {
    const [meetings, setMeetings] = useState([]);
    const [title, setTitle] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const navigate = useNavigate();
    const username = localStorage.getItem("username") || "Guest";

    useEffect(() => {
        // Authentication check removed to allow public meeting creation
        // if (!localStorage.getItem("username")) {
        //     navigate("/login");
        //     return;
        // }

        fetchMeetings();
    }, [navigate]);

    const fetchMeetings = () => {
        axios.get(`${API_BASE_URL}/api/meetings/`, { withCredentials: true })
            .then(res => setMeetings(res.data))
            .catch(err => console.error(err));
    };

    const createMeeting = () => {
        if (!title) return alert("Enter meeting title!");
        if (!startTime) return alert("Select start time!");

        const roomId = Math.random().toString(36).substring(2, 10);

        console.log("Creating meeting with:", { title, room_id: roomId, start_time: startTime });

        // Format dates to ISO if needed, or send as is if backend accepts standard ISO from datetime-local
        // datetime-local gives "YYYY-MM-DDTHH:mm" which is close to ISO.

        axios.post(`${API_BASE_URL}/api/meetings/`, {
            title,
            room_id: roomId,
            start_time: new Date(startTime).toISOString(),
            end_time: endTime ? new Date(endTime).toISOString() : null
        }, { withCredentials: true })
            .then(res => {
                console.log("Meeting created successfully:", res.data);
                setTitle("");
                setStartTime("");
                setEndTime("");
                fetchMeetings();
                navigate(`/meeting/${roomId}`);
            })
            .catch(err => {
                console.error("Error creating meeting:", err);
                console.error("Error response:", err.response);

                if (err.response?.status === 401) {
                    alert("Authentication Error: Please login again.");
                    navigate("/login");
                } else if (err.response?.data) {
                    alert(`Error creating meeting: ${JSON.stringify(err.response.data)}`);
                } else {
                    alert(`Network Error: ${err.message}. Ensure backend is running.`);
                }
            });
    };

    const handleLogout = async () => {
        try {
            await axios.post(`${API_BASE_URL}/api/logout/`, {}, { withCredentials: true });
            localStorage.removeItem("username");
            localStorage.removeItem("userId");
            navigate("/login");
        } catch (err) {
            console.error("Logout error:", err);
        }
    };

    const copyRoomLink = (roomId) => {
        const link = `${window.location.origin}/meeting/${roomId}`;
        navigator.clipboard.writeText(link);
        alert("Room link copied to clipboard!");
    };

    const deleteMeeting = (roomId) => {
        if (window.confirm("Are you sure you want to delete this meeting?")) {
            axios.delete(`${API_BASE_URL}/api/meetings/${roomId}/`, { withCredentials: true })
                .then(() => {
                    alert("Meeting deleted!");
                    fetchMeetings();
                })
                .catch(err => {
                    console.error("Delete error:", err);
                    alert("Failed to delete meeting.");
                });
        }
    };

    return (
        <div className="dashboard-container">
            <div className="dashboard-header">
                <h1>Video Conference Platform</h1>
                <div className="user-info">
                    <span>Welcome, <strong>{username}</strong></span>
                    <button onClick={handleLogout} className="logout-btn">Logout</button>
                </div>
            </div>

            <div className="create-meeting-section">
                <h2>Create New Meeting</h2>
                <div className="create-meeting-form">
                    <input
                        type="text"
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        placeholder="Enter Meeting Title"
                        className="title-input"
                    />
                    <div className="date-inputs">
                        <label>Start Time</label>
                        <input
                            type="datetime-local"
                            value={startTime}
                            onChange={e => setStartTime(e.target.value)}
                        />
                    </div>
                    <div className="date-inputs">
                        <label>End Time (Optional)</label>
                        <input
                            type="datetime-local"
                            value={endTime}
                            onChange={e => setEndTime(e.target.value)}
                        />
                    </div>
                    <button onClick={createMeeting} className="create-btn">Create Meeting</button>
                </div>
            </div>

            <div className="meetings-section">
                <h2>Your Meetings</h2>
                {meetings.length === 0 ? (
                    <p className="no-meetings">No meetings yet. Create one to get started!</p>
                ) : (
                    <div className="meetings-grid">
                        {meetings.map(m => (
                            <div key={m.id} className="meeting-card">
                                <h3>{m.title}</h3>
                                <p className="room-id">Room ID: {m.room_id}</p>
                                <p className="start-time">
                                    Started: {new Date(m.start_time).toLocaleString()}
                                </p>
                                <div className="meeting-actions">
                                    <button
                                        onClick={() => navigate(`/meeting/${m.room_id}`)}
                                        className="join-btn"
                                    >
                                        Join
                                    </button>
                                    <button
                                        onClick={() => copyRoomLink(m.room_id)}
                                        className="copy-btn"
                                    >
                                        Copy
                                    </button>
                                    <button
                                        onClick={() => deleteMeeting(m.room_id)}
                                        className="delete-meeting-btn"
                                        title="Delete Meeting"
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
