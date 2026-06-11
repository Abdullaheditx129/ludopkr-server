const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Active games store karenge
const activeGames = new Map();
const waitingPlayers = [];

// Home route - check server status
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    game: 'Ludo PKR',
    version: '1.0.0',
    serverTime: new Date().toISOString(),
    activeGames: activeGames.size,
    waitingPlayers: waitingPlayers.length,
    message: '🇵🇰 Ludo PKR Server is running for Pakistan 🇵🇰'
  });
});

// Socket.IO events
io.on('connection', (socket) => {
  console.log(`✅ New player connected: ${socket.id}`);
  console.log(`📊 Total players online: ${io.engine.clientsCount}`);

  // Player join game
  socket.on('findMatch', (playerData) => {
    console.log(`Player ${socket.id} is looking for match`);
    
    const player = {
      id: socket.id,
      name: playerData.name || `Player_${socket.id.slice(-4)}`,
      rating: playerData.rating || 1000
    };
    
    waitingPlayers.push(player);
    
    // Agar 2 players wait kar rahe hain toh game start karo
    if (waitingPlayers.length >= 2) {
      const player1 = waitingPlayers.shift();
      const player2 = waitingPlayers.shift();
      
      const gameId = `game_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      
      activeGames.set(gameId, {
        id: gameId,
        players: [player1, player2],
        status: 'active',
        currentTurn: player1.id,
        startTime: new Date().toISOString()
      });
      
      // Dono players ko batao game mil gaya
      io.to(player1.id).emit('matchFound', {
        gameId: gameId,
        opponent: player2,
        turn: true
      });
      
      io.to(player2.id).emit('matchFound', {
        gameId: gameId,
        opponent: player1,
        turn: false
      });
      
      console.log(`🎮 New game started: ${gameId} between ${player1.name} and ${player2.name}`);
    } else {
      socket.emit('waitingForPlayer', {
        message: 'Searching for opponent...',
        waitingCount: waitingPlayers.length
      });
    }
  });
  
  // Roll dice
  socket.on('rollDice', (gameId, callback) => {
    const game = activeGames.get(gameId);
    
    if (!game) {
      callback({ success: false, error: 'Game not found' });
      return;
    }
    
    // Check turn hai ya nahi
    if (game.currentTurn !== socket.id) {
      callback({ success: false, error: 'Not your turn!' });
      return;
    }
    
    // Dice roll karo - 1 se 6
    const diceValue = Math.floor(Math.random() * 6) + 1;
    
    callback({ success: true, diceValue: diceValue });
    
    // Dusre player ko batao
    const otherPlayerId = game.players.find(p => p.id !== socket.id).id;
    io.to(otherPlayerId).emit('opponentRolled', {
      diceValue: diceValue,
      currentTurn: otherPlayerId
    });
    
    // Turn change karo
    game.currentTurn = otherPlayerId;
    activeGames.set(gameId, game);
  });
  
  // Leave game
  socket.on('leaveGame', (gameId) => {
    const game = activeGames.get(gameId);
    if (game) {
      const otherPlayer = game.players.find(p => p.id !== socket.id);
      if (otherPlayer) {
        io.to(otherPlayer.id).emit('opponentLeft', {
          message: 'Opponent left the game'
        });
      }
      activeGames.delete(gameId);
      console.log(`Game ${gameId} ended - player left`);
    }
  });
  
  // Disconnect handle
  socket.on('disconnect', () => {
    console.log(`❌ Player disconnected: ${socket.id}`);
    
    // Waiting list se remove karo
    const waitingIndex = waitingPlayers.findIndex(p => p.id === socket.id);
    if (waitingIndex !== -1) {
      waitingPlayers.splice(waitingIndex, 1);
      console.log(`Removed from waiting list`);
    }
    
    // Active games se remove karo
    for (const [gameId, game] of activeGames) {
      if (game.players.some(p => p.id === socket.id)) {
        const otherPlayer = game.players.find(p => p.id !== socket.id);
        if (otherPlayer && io.sockets.sockets.get(otherPlayer.id)) {
          io.to(otherPlayer.id).emit('opponentLeft', {
            message: 'Opponent disconnected'
          });
        }
        activeGames.delete(gameId);
        console.log(`Game ${gameId} ended - player disconnected`);
      }
    }
  });
});

// Server start karo
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('═══════════════════════════════════════');
  console.log('🎲     LUDO PKR SERVER STARTED        🎲');
  console.log('═══════════════════════════════════════');
  console.log(`📡 Port: ${PORT}`);
  console.log(`🌐 Local: http://localhost:${PORT}`);
  console.log(`🕐 Started: ${new Date().toLocaleString('pk')}`);
  console.log('═══════════════════════════════════════');
  console.log('🇵🇰  Server ready for Pakistan players  🇵🇰');
  console.log('═══════════════════════════════════════');
  console.log('');
});