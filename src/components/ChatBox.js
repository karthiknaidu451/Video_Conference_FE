import React, { useState } from 'react';

export default function ChatBox({ socketRef, username }) {
    const [chat, setChat] = useState([]);
    const [message, setMessage] = useState("");

    const sendMessage = () => {
        socketRef.current.send(JSON.stringify({ type: 'chat', username, message }));
        setMessage("");
    };

    socketRef.current.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'chat') setChat(prev => [...prev, `${data.username}: ${data.message}`]);
    };

    return (
        <div className="chat-box">
            <div className="messages">
                {chat.map((msg, i) => <p key={i}>{msg}</p>)}
            </div>
            <input value={message} onChange={e => setMessage(e.target.value)} />
            <button onClick={sendMessage}>Send  </button>
        </div>
    );
}
