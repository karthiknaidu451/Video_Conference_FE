const hostname = window.location.hostname || "127.0.0.1";
const API_BASE_URL = process.env.REACT_APP_API_URL || `http://${hostname}:8000`;
const WS_BASE_URL = process.env.REACT_APP_WS_URL || `ws://${hostname}:8000`;

export { API_BASE_URL, WS_BASE_URL };
