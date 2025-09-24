const express = require('express');
const http = require('http');
const WebSocket = require('ws');
let uuidv4;

(async () => {
  const { v4 } = await import('uuid');
  uuidv4 = v4;
})();

const cors = require('cors');

const app = express();
const path = require('path');

// Serve static files from the "public" folder
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());

const PORT = 3000;

// Store game rooms and clients
const games = {}; // gameId -> { players: Set of sockets }

function broadcast(gameId, message, excludeSocket = null) {
  if (!games[gameId]) return;

  games[gameId].players.forEach(client => {
    if (client !== excludeSocket && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  });
}

wss.on('connection', (ws) => {
  let currentGameId = null;

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch (e) {
      console.error("Invalid JSON:", e);
      return;
    }

    switch (msg.type) {
      case 'join':
        const { gameId } = msg;
        currentGameId = gameId;

        if (!games[gameId]) {
          games[gameId] = { players: new Set() };
        }

        games[gameId].players.add(ws);
        console.log(`Client joined game ${gameId}`);
        break;

      case 'move':
        if (!currentGameId) return;
        console.log(`Move in game ${currentGameId}:`, msg.move);

        // Broadcast the move to all other clients in the same game
        broadcast(currentGameId, { type: 'move', move: msg.move }, ws);
        break;

      default:
        console.log("Unknown message type:", msg.type);
    }
  });

  ws.on('close', () => {
    if (currentGameId && games[currentGameId]) {
      games[currentGameId].players.delete(ws);
      if (games[currentGameId].players.size === 0) {
        delete games[currentGameId];
        console.log(`Game ${currentGameId} deleted (empty)`);
      }
    }
  });
});

app.post('/create-game', (req, res) => {
  const gameId = uuidv4();
  res.json({ gameId });
});

server.listen(PORT, () => {
  console.log(`Server with WebSocket running on http://localhost:${PORT}`);
});
