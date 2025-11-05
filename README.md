Server README
=============

Minimal Node.js relay server for the Secret Messenger demo.

Features:
- HTTP endpoints:
  - GET /health
  - POST /upload  (accepts encrypted blob metadata)
  - GET /download/:fileId
- WebSocket relay on same port: registers clients (type:'register') and relays messages (type:'message').

Notes:
- This is a demo server. It stores uploaded encrypted blobs in the local 'uploads/' folder.
- For production, use S3 or another object storage service (uploads may be lost if the hosting filesystem is ephemeral).
- The server listens on process.env.PORT (required by many PaaS providers).

Run locally:
  cd server
  npm install
  node index.js
The server will listen on http://localhost:3001 by default.

When deploying to a host (Render, Fly, Railway, etc), make sure to set proper environment variables and replace file storage with S3 or similar for reliability.
