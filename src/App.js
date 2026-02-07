import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from "react-router-dom";

import Login from "./components/Login";
import Register from "./components/Register";
import Dashboard from "./components/Dashboard";
import MeetingRoom from "./components/MeetingRoom";

import AdminDashboard from "./components/AdminDashboard";

function MeetingRoomWrapper() {
    const { roomName } = useParams();
    return <MeetingRoom roomName={roomName} />;
}

function App() {
    return (
        <Router>
            <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/meeting/:roomName" element={<MeetingRoomWrapper />} />
            </Routes>
        </Router>
    );
}

export default App;
