// server/index.js — ready-for-deploy (HTTP + WebSocket on same port)
const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const http = require('http');
const WebSocket = require('ws');

const app = express();
app.use(bodyParser.json({ limit: '100mb' }));

// Simple health-check
app.get('/health', (req, res) => res.json({ ok: true }));

// uploads folder (for demo; on production consider S3)
const UPLOADS = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS);

// client map: userId -> { ws, publicKey, nick }
const clients = new Map();

function notifyRecipient(userId, payload) {
  const entry = clients.get(userId);
  if (entry && entry.ws && entry.ws.readyState === WebSocket.OPEN) {
    entry.ws.send(JSON.stringify(payload));
  }
}

// upload encrypted blob metadata
app.post('/upload', (req, res) => {
  try {
    const { to, from, filename, cipherBase64, nonce, encKey, size } = req.body;
    const id = uuidv4();
    const doc = { id, to, from, filename, cipherBase64, nonce, encKey, size, ts: Date.now() };
    fs.writeFileSync(path.join(UPLOADS, id + '.json'), JSON.stringify(doc));
    // notify recipient if online
    notifyRecipient(to, { type: 'file', fileId: id, from, filename, ts: Date.now() });
    res.json({ ok: true, fileId: id });
  } catch (e) {
    console.error('upload error', e);
    res.status(500).json({ ok: false });
  }
});

app.get('/download/:fileId', (req, res) => {
  try {
    const id = req.params.fileId;
    const p = path.join(UPLOADS, id + '.json');
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'not found' });
    const doc = JSON.parse(fs.readFileSync(p));
    res.json({ cipherBase64: doc.cipherBase64, nonce: doc.nonce, encKey: doc.encKey, filename: doc.filename });
  } catch (e) {
    console.error('download error', e);
    res.status(500).json({ error: 'server error' });
  }
});

// create http server and attach ws
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
  console.log('ws connected');
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'register') {
        // { type:'register', userId, publicKey, nick }
        clients.set(msg.userId, { ws, publicKey: msg.publicKey, nick: msg.nick });
        console.log('registered', msg.userId, msg.nick);
        return;
      }
      if (msg.type === 'message') {
        // relay to recipient if online
        const entry = clients.get(msg.to);
        if (entry && entry.ws && entry.ws.readyState === WebSocket.OPEN) {
          entry.ws.send(JSON.stringify(msg));
        } else {
          // recipient offline
          console.log('recipient offline or not found', msg.to);
        }
        return;
      }
    } catch (e) {
      console.warn('bad ws msg', e);
    }
  });

  ws.on('close', () => {
    for (const [id, entry] of clients.entries()) {
      if (entry.ws === ws) clients.delete(id);
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
