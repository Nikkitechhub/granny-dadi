
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const rooms = new Map();

function makeCode() {
  return Math.random().toString(36)
    .substring(2, 7).toUpperCase();
}

io.on("connection", (socket) => {

  socket.on("createRoom", (callback) => {
    let code = makeCode();

    while (rooms.has(code)) {
      code = makeCode();
    }

    rooms.set(code, new Map());

    joinRoom(socket, code, callback);
  });

  socket.on("joinRoom", (code, callback) => {
    joinRoom(socket, code, callback);
  });

  function joinRoom(socket, code, callback) {
    const room = rooms.get(code);

    if (!room) {
      return callback({
        ok: false,
        message: "Room not found!"
      });
    }

    if (room.size >= 4) {
      return callback({
        ok: false,
        message: "Room is full!"
      });
    }

    const players = Array.from(room.entries())
      .map(([id, position]) => ({ id, position }));

    const position = { x: 0, y: 1, z: 3 };

    room.set(socket.id, position);
    socket.join(code);
    socket.data.roomCode = code;

    callback({
      ok: true,
      code,
      players
    });

    socket.to(code).emit("playerJoined", {
      id: socket.id,
      position
    });
  }

  socket.on("move", (position) => {
    const code = socket.data.roomCode;
    if (!code || !rooms.has(code)) return;

    const safePosition = {
      x: Math.max(-9, Math.min(9, Number(position.x) || 0)),
      y: 1,
      z: Math.max(-9, Math.min(9, Number(position.z) || 0))
    };

    rooms.get(code).set(socket.id, safePosition);

    socket.to(code).emit("playerMoved", {
      id: socket.id,
      position: safePosition
    });
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    if (!code || !rooms.has(code)) return;

    const room = rooms.get(code);

    room.delete(socket.id);
    socket.to(code).emit("playerLeft", socket.id);

    if (room.size === 0) {
      rooms.delete(code);
    }
  });
});

server.listen(3000, () => {
  console.log("Game running on port 3000");
});
