import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

// Polyfills for simple-peer (Node.js globals in browser)
if (typeof window !== 'undefined') {
  window.global = window;
  if (!window.process) {
    window.process = {
      env: { NODE_ENV: 'development' },
      version: '',
      nextTick: (fn, ...args) => setTimeout(() => fn(...args), 0),
      browser: true,
      on: () => { },
      removeListener: () => { },
      emit: () => { },
      cwd: () => '/',
    };
  }
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
