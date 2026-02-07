import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Peer from "simple-peer";
import { WS_BASE_URL } from "../config";
import "../styles/MeetingRoom.css";

export default function MeetingRoom() {
    const { roomName } = useParams();
    const navigate = useNavigate();
    const [peers, setPeers] = useState([]);
    const [messages, setMessages] = useState([]);
    const [messageInput, setMessageInput] = useState("");
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoOff, setIsVideoOff] = useState(false);
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [handRaised, setHandRaised] = useState(false);
    const [showChat, setShowChat] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const showChatRef = useRef(false);
    const [reactions, setReactions] = useState([]);
    const [username, setUsername] = useState("");

    // Track raised hands of others: Set of userIds
    const [participants, setParticipants] = useState([]);
    const [showParticipants, setShowParticipants] = useState(false);
    const [raisedHands, setRaisedHands] = useState(new Set());
    const [myUserId, setMyUserId] = useState(null);
    const myUserIdRef = useRef(null);
    const [isRecording, setIsRecording] = useState(false);

    const socketRef = useRef();
    const handleWebSocketMessageRef = useRef();
    const userVideo = useRef();
    const peersRef = useRef([]);
    const participantsRef = useRef([]);
    const screenStreamRef = useRef();
    const localStreamRef = useRef();
    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);


    const [isConnected, setIsConnected] = useState(false);
    const [isJoined, setIsJoined] = useState(false);
    const messagesEndRef = useRef(null);

    // Sync participantsRef and myUserIdRef
    useEffect(() => {
        participantsRef.current = participants;
    }, [participants]);

    useEffect(() => {
        myUserIdRef.current = myUserId;
    }, [myUserId]);

    useEffect(() => {
        showChatRef.current = showChat;
        if (showChat) {
            setUnreadCount(0);
        }
    }, [showChat]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    // Check if user is already logged in
    useEffect(() => {
        const storedUsername = localStorage.getItem("username");
        if (storedUsername) {
            setUsername(storedUsername);
            // We still want them to see the join screen for audio/video check
        }
    }, []);

    const startMeeting = () => {
        if (!username.trim()) {
            alert("Please enter your name");
            return;
        }
        localStorage.setItem("username", username);
        setIsJoined(true);
    };

    useEffect(() => {
        if (!isJoined) return;
        let isEffectActive = true;

        const connectWebSocket = () => {
            if (!isEffectActive) return;

            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            // Use WS_BASE_URL but replace ws: with wss: if on https
            const baseWs = WS_BASE_URL.replace(/^ws(s)?:/, protocol);
            const wsUrl = `${baseWs}/ws/meeting/${roomName}/`;

            console.log("Connecting to WebSocket:", wsUrl);
            socketRef.current = new WebSocket(wsUrl);

            socketRef.current.onopen = () => {
                if (!isEffectActive) {
                    socketRef.current.close();
                    return;
                }
                console.log("WebSocket Connected ✅");
                setIsConnected(true);
                if (socketRef.current.readyState === WebSocket.OPEN) {
                    socketRef.current.send(JSON.stringify({
                        type: "join",
                        username: username
                    }));
                }
            };

            socketRef.current.onmessage = (event) => {
                if (!isEffectActive) return;
                try {
                    const data = JSON.parse(event.data);
                    handleWebSocketMessageRef.current?.(data);
                } catch (e) {
                    console.error("Error parsing WS message:", e);
                }
            };

            socketRef.current.onclose = (e) => {
                setIsConnected(false);
                // Only reconnect if the disconnect wasn't intentional (not unmounting)
                if (isEffectActive) {
                    console.log("WebSocket Disconnected ❌. Retrying in 3s...", e.reason);
                    setTimeout(() => {
                        if (isEffectActive) connectWebSocket();
                    }, 3000);
                } else {
                    console.log("WebSocket Closed intentionally.");
                }
            };

            socketRef.current.onerror = (err) => {
                console.error("WebSocket Error:", err);
                if (socketRef.current) socketRef.current.close();
            };
        };

        navigator.mediaDevices.getUserMedia({ video: true, audio: true })
            .then(stream => {
                if (!isEffectActive) {
                    stream.getTracks().forEach(t => t.stop());
                    return;
                }
                localStreamRef.current = stream;
                if (userVideo.current) {
                    userVideo.current.srcObject = stream;
                }
                connectWebSocket();
            })
            .catch(err => {
                console.error("Error accessing media devices:", err);
                if (isEffectActive) {
                    alert("Camera/Microphone access denied. Entering into Chat-only mode.");
                    connectWebSocket();
                }
            });

        return () => {
            isEffectActive = false;
            if (socketRef.current) {
                socketRef.current.close();
            }
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.stop();
            }
            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach(track => track.stop());
            }
            peersRef.current.forEach(({ peer }) => {
                try {
                    peer.destroy();
                } catch (err) { }
            });
            peersRef.current = [];
            setPeers([]);
        };
    }, [isJoined, roomName, username]);

    const handleWebSocketMessage = (data) => {
        console.log("WebSocket Message Received:", data);
        switch (data.type) {
            case "welcome":
                setMyUserId(data.userId);
                myUserIdRef.current = data.userId;
                break;
            case "participants-list":
                setParticipants(prev => {
                    const uniqueParticipants = [];
                    const seenIds = new Set();

                    data.participants.forEach(p => {
                        // Skip if it's us (we handle ourselves separately in the UI)
                        if (p.userId === myUserIdRef.current) return;

                        if (!seenIds.has(p.userId)) {
                            seenIds.add(p.userId);
                            uniqueParticipants.push(p);
                        }
                    });
                    return uniqueParticipants;
                });
                break;
            case "user-joined":
                if (data.userId !== myUserIdRef.current) {
                    setParticipants(prev => {
                        if (prev.find(p => p.userId === data.userId)) return prev;
                        return [...prev, { userId: data.userId, username: data.username }];
                    });
                    handleUserJoined(data.userId, data.username);
                }
                break;
            case "offer":
                const senderName = data.username || participantsRef.current.find(p => p.userId === data.sender)?.username || "Participant";
                handleOffer(data.offer, data.sender, senderName);
                break;
            case "answer":
                handleAnswer(data.answer, data.sender);
                break;
            case "ice-candidate":
                handleIceCandidate(data.candidate, data.sender);
                break;
            case "user-left":
                handleUserLeft(data.userId);
                setParticipants(prev => prev.filter(p => p.userId !== data.userId));
                break;
            case "chat":
                setMessages(msgs => [...msgs, data]);
                if (!showChatRef.current && data.sender !== username) {
                    setUnreadCount(prev => prev + 1);
                }
                break;
            case "raise-hand":
                handleRaiseHandEvent(data.sender_id);
                break;
            case "reaction":
                handleReactionEvent(data.reaction, data.sender_id);
                break;
            default:
                break;
        }
    };
    handleWebSocketMessageRef.current = handleWebSocketMessage;

    const handleUserJoined = (userId, newUsername) => {
        // Ignore if it's us
        if (userId === myUserIdRef.current) return;

        console.log("User joined:", userId, newUsername);
        // Check if peer already exists to avoid duplicates
        const existingPeer = peersRef.current.find(p => p.peerID === userId);
        if (existingPeer) {
            console.log("Peer already exists for user:", userId);
            return;
        }

        const peer = createPeer(userId, localStreamRef.current, username);
        peersRef.current.push({
            peerID: userId,
            peer,
            username: newUsername
        });
        setPeers(users => [...users, { peerID: userId, peer, username: newUsername }]);
    };

    const createPeer = (userToSignal, stream, myName) => {
        const peer = new Peer({
            initiator: true,
            trickle: false,
            stream,
        });

        peer.on("signal", signal => {
            if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    type: "offer",
                    offer: signal,
                    target: userToSignal,
                    username: myName
                }));
            }
        });

        return peer;
    };

    const handleOffer = (offer, senderId, senderName) => {
        // 1. Ignore if it's from ourselves
        if (senderId === myUserIdRef.current) return;

        console.log("Received offer from:", senderId, senderName);

        // 2. Ignore if we already have a connection for this user
        const existingPeer = peersRef.current.find(p => p.peerID === senderId);
        if (existingPeer) {
            console.log("Ignoring redundant offer for existing peer:", senderId);
            return;
        }

        const peer = addPeer(offer, senderId, localStreamRef.current, username);
        peersRef.current.push({
            peerID: senderId,
            peer,
            username: senderName
        });
        setPeers(users => [...users, { peerID: senderId, peer, username: senderName }]);
    };

    const addPeer = (incomingSignal, senderId, stream, myName) => {
        const peer = new Peer({
            initiator: false,
            trickle: false,
            stream,
        });

        peer.on("signal", signal => {
            if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    type: "answer",
                    answer: signal,
                    target: senderId,
                    username: myName
                }));
            }
        });

        peer.signal(incomingSignal);

        return peer;
    };

    const handleAnswer = (answer, senderId) => {
        const item = peersRef.current.find(p => p.peerID === senderId);
        if (item && !item.peer.destroyed) {
            try {
                item.peer.signal(answer);
            } catch (err) {
                console.warn("Peer signaling answer failed (possibly state mismatch):", err);
            }
        }
    };

    const handleIceCandidate = (candidate, senderId) => {
        const item = peersRef.current.find(p => p.peerID === senderId);
        if (item && !item.peer.destroyed) {
            try {
                item.peer.signal(candidate);
            } catch (err) {
                console.warn("ICE candidate signaling failed:", err);
            }
        }
    };

    const handleUserLeft = (userId) => {
        console.log("User left:", userId);
        const peerObj = peersRef.current.find(p => p.peerID === userId);
        if (peerObj) {
            peerObj.peer.destroy();
        }
        const peersArr = peersRef.current.filter(p => p.peerID !== userId);
        peersRef.current = peersArr;
        setPeers(peersArr);

        // Remove from raised hands
        setRaisedHands(prev => {
            const newSet = new Set(prev);
            newSet.delete(userId);
            return newSet;
        });
    };

    const handleRaiseHandEvent = (senderId) => {
        setRaisedHands(prev => {
            const newSet = new Set(prev);
            if (newSet.has(senderId)) {
                newSet.delete(senderId);
            } else {
                newSet.add(senderId);
            }
            return newSet;
        });
    };

    const handleReactionEvent = (reaction, senderId) => {
        const id = Date.now();
        const x = Math.random() * 80 + 10; // Random position 10-90%
        setReactions(prev => [...prev, { id, emoji: reaction, left: `${x}%` }]);

        setTimeout(() => {
            setReactions(prev => prev.filter(r => r.id !== id));
        }, 2000);
    };

    const toggleMute = () => {
        if (localStreamRef.current) {
            const audioTrack = localStreamRef.current.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setIsMuted(!audioTrack.enabled);
            }
        }
    };

    const toggleVideo = () => {
        if (localStreamRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setIsVideoOff(!videoTrack.enabled);
            }
        }
    };

    const toggleHand = () => {
        setHandRaised(!handRaised);
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                type: 'raise-hand',
                sender: username
            }));
        }
    };

    const sendReaction = (emoji) => {
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                type: 'reaction',
                reaction: emoji,
                sender: username
            }));
            // Show local reaction too
            handleReactionEvent(emoji, 'me');
        }
    };

    const shareScreen = async () => {
        if (!isScreenSharing) {
            try {
                const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
                screenStreamRef.current = screenStream;
                const videoTrack = screenStream.getVideoTracks()[0];

                peersRef.current.forEach(({ peer }) => {
                    const sender = peer._pc.getSenders().find(s => s.track.kind === 'video');
                    if (sender) {
                        sender.replaceTrack(videoTrack);
                    }
                });

                if (userVideo.current) {
                    userVideo.current.srcObject = screenStream;
                }
                setIsScreenSharing(true);

                videoTrack.onended = () => {
                    stopScreenShare();
                };
            } catch (err) {
                console.error("Error sharing screen:", err);
            }
        } else {
            stopScreenShare();
        }
    };

    const stopScreenShare = async () => {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
        }

        const videoTrack = localStreamRef.current.getVideoTracks()[0];

        peersRef.current.forEach(({ peer }) => {
            const sender = peer._pc.getSenders().find(s => s.track.kind === 'video');
            if (sender) {
                sender.replaceTrack(videoTrack);
            }
        });

        if (userVideo.current) {
            userVideo.current.srcObject = localStreamRef.current;
        }
        setIsScreenSharing(false);
    };

    const toggleRecording = async () => {
        if (!isRecording) {
            try {
                // For a true "meeting recording", we record the screen/tab
                const screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: { frameRate: 30 },
                    audio: true
                });

                // Combine with local audio if needed, or just use screen audio
                const tracks = [...screenStream.getTracks()];
                const combinedStream = new MediaStream(tracks);

                recordedChunksRef.current = [];
                const options = { mimeType: 'video/webm; codecs=vp9' };
                const mediaRecorder = new MediaRecorder(combinedStream, options);

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        recordedChunksRef.current.push(event.data);
                    }
                };

                mediaRecorder.onstop = () => {
                    const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = url;
                    a.download = `meeting-record-${roomName}-${new Date().getTime()}.webm`;
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(() => {
                        document.body.removeChild(a);
                        window.URL.revokeObjectURL(url);
                    }, 100);

                    // Stop all tracks of the recording stream
                    combinedStream.getTracks().forEach(track => track.stop());
                    setIsRecording(false);
                };

                mediaRecorderRef.current = mediaRecorder;
                mediaRecorder.start();
                setIsRecording(true);

                // If user stops sharing via browser UI
                screenStream.getVideoTracks()[0].onended = () => {
                    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                        mediaRecorderRef.current.stop();
                    }
                };

            } catch (err) {
                console.error("Error starting recording:", err);
                alert("Failed to start recording. Please ensure you grant screen sharing permissions.");
            }
        } else {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.stop();
            }
        }
    };

    const handleMention = (name) => {
        setMessageInput(prev => `${prev}@${name} `.trimStart());
        setShowChat(true);
    };

    const renderMessage = (text) => {
        const parts = text.split(/(@\w+)/g);
        return parts.map((part, i) =>
            part.startsWith('@') ? <span key={i} className="mention">{part}</span> : part
        );
    };

    const sendMessage = () => {
        console.log("Attempting to send message:", messageInput);
        if (messageInput.trim() && socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            const messageData = {
                type: "chat",
                message: messageInput,
                sender: username,
                timestamp: new Date().toLocaleTimeString()
            };
            socketRef.current.send(JSON.stringify(messageData));
            console.log("Message sent to WS server");
            setMessageInput("");
        } else {
            console.error("Cannot send message. Socket State:", socketRef.current ? socketRef.current.readyState : "null");
        }
    };

    const leaveMeeting = () => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
        }
        if (socketRef.current) {
            socketRef.current.close();
        }
        navigate("/dashboard");
    };

    if (!isJoined) {
        return (
            <div className="lobby-container">
                <div className="lobby-card">
                    <h1>Ready to join?</h1>
                    <p>Meeting: <strong>{roomName}</strong></p>

                    <div className="name-input-group">
                        <label>How should we call you?</label>
                        <input
                            type="text"
                            placeholder="Enter your name"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && startMeeting()}
                        />
                    </div>

                    <button className="join-meeting-btn" onClick={startMeeting}>
                        Join Meeting
                    </button>

                    <div className="lobby-footer">
                        <button className="back-btn" onClick={() => navigate("/dashboard")}>
                            Back to Dashboard
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="meeting-room">
            <div className="meeting-header">
                <div className="room-info">
                    <h2>{roomName}</h2>
                    <span className="member-count">{participants.length + 1} members joined</span>
                    {isRecording && <span className="recording-badge">🔴 REC</span>}
                </div>
                <div className="header-actions">
                    <button className="copy-link-btn" onClick={() => {
                        navigator.clipboard.writeText(window.location.href);
                        alert("Link copied!");
                    }}>Copy Link</button>
                    <button className="leave-btn" onClick={leaveMeeting}>Leave</button>
                </div>
            </div>

            <div className={`main-container ${showChat || showParticipants ? "with-panel" : ""}`}>
                <div className="video-grid">
                    <div className={`video-container ${handRaised ? 'hand-raised' : ''}`}>
                        <video ref={userVideo} autoPlay muted playsInline />
                        <div className="video-label">{username} (You)</div>
                    </div>

                    {peers.map((peer, index) => (
                        <Video
                            key={peer.peerID}
                            peer={peer.peer}
                            username={peer.username}
                            isHandRaised={raisedHands.has(peer.peerID)}
                        />
                    ))}
                </div>

                {/* Floating Reactions */}
                {reactions.map(r => (
                    <div key={r.id} className="floating-reaction" style={{ left: r.left }}>
                        {r.emoji}
                    </div>
                ))}
            </div>

            <div className="controls-bar">
                <button
                    className={`control-btn ${isMuted ? "danger-on" : ""}`}
                    onClick={toggleMute}
                    data-tooltip={isMuted ? "Unmute" : "Mute"}
                >
                    {isMuted ? "🔇" : "🎤"}
                </button>
                <button
                    className={`control-btn ${isVideoOff ? "danger-on" : ""}`}
                    onClick={toggleVideo}
                    data-tooltip={isVideoOff ? "Start Video" : "Stop Video"}
                >
                    {isVideoOff ? "🚫" : "📹"}
                </button>
                <button
                    className={`control-btn ${isScreenSharing ? "active" : ""}`}
                    onClick={shareScreen}
                    data-tooltip={isScreenSharing ? "Stop Sharing" : "Share Screen"}
                >
                    {isScreenSharing ? "stop" : "🖥️"}
                </button>

                <button
                    className={`control-btn ${handRaised ? "active" : ""}`}
                    onClick={toggleHand}
                    data-tooltip={handRaised ? "Lower Hand" : "Raise Hand"}
                >
                    ✋
                </button>

                <button className="control-btn" onClick={() => sendReaction('👍')} data-tooltip="Like">👍</button>
                <button className="control-btn" onClick={() => sendReaction('❤️')} data-tooltip="Love">❤️</button>
                <button className="control-btn" onClick={() => sendReaction('🎉')} data-tooltip="Celebrate">🎉</button>

                <button
                    className={`control-btn ${isRecording ? "danger-on" : ""}`}
                    onClick={toggleRecording}
                    data-tooltip={isRecording ? "Stop Recording" : "Record Meeting"}
                >
                    {isRecording ? "🔴" : "⏺️"}
                </button>

                <button
                    className={`control-btn ${showParticipants ? "active" : ""}`}
                    onClick={() => {
                        setShowParticipants(!showParticipants);
                        setShowChat(false);
                    }}
                    data-tooltip="Participants"
                >
                    👥
                </button>

                <button
                    className={`control-btn ${showChat ? "active" : ""}`}
                    onClick={() => {
                        setShowChat(!showChat);
                        setShowParticipants(false);
                    }}
                    data-tooltip="Chat"
                >
                    💬
                    {unreadCount > 0 && !showChat && (
                        <span className="unread-badge">{unreadCount}</span>
                    )}
                </button>
            </div>

            <div className={`side-panel ${showParticipants ? "" : "hidden"}`}>
                <div className="panel-header">
                    <span>Participants ({participants.length})</span>
                    <span className="close-panel" onClick={() => setShowParticipants(false)}>✕</span>
                </div>
                <div className="participants-list">
                    {/* Always show self first */}
                    <div className="participant-item current-user">
                        <div className="participant-avatar">
                            {username.charAt(0).toUpperCase()}
                        </div>
                        <div className="participant-name">
                            {username} (You)
                        </div>
                    </div>
                    {participants.map((p, idx) => (
                        <div key={p.userId || idx} className="participant-item" onClick={() => handleMention(p.username)}>
                            <div className="participant-avatar">
                                {p.username.charAt(0).toUpperCase()}
                            </div>
                            <div className="participant-name">
                                {p.username}
                            </div>
                            {raisedHands.has(p.userId) && <span className="hand-icon">✋</span>}
                        </div>
                    ))}
                </div>
            </div>

            <div className={`side-panel chat-panel ${showChat ? "" : "hidden"}`}>
                <div className="panel-header">
                    <span>Chat</span>
                    <div className="header-actions">
                        <span className={`status-dot ${isConnected ? 'online' : 'offline'}`} title={isConnected ? "Connected" : "Disconnected"}></span>
                        <span className="close-panel" onClick={() => setShowChat(false)}>✕</span>
                    </div>
                </div>
                <div className="messages">
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`message ${msg.sender === username ? 'mine' : ''}`}>
                            <strong>{msg.sender}</strong>
                            <p>{renderMessage(msg.message)}</p>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>
                <div className="message-input">
                    <input
                        type="text"
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                        placeholder="Type a message..."
                    />
                    <button className="send-btn" onClick={sendMessage}>Send</button>
                </div>
            </div>
        </div>
    );
}

function Video({ peer, username, isHandRaised }) {
    const ref = useRef();

    useEffect(() => {
        peer.on("stream", stream => {
            if (ref.current) {
                ref.current.srcObject = stream;
            }
        });
    }, [peer]);

    return (
        <div className={`video-container ${isHandRaised ? 'hand-raised' : ''}`}>
            <video ref={ref} autoPlay playsInline />
            <div className="video-label">{username || "Participant"}</div>
        </div>
    );
}
