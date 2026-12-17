
import * as THREE from "three";
import { io } from "socket.io-client";

const socket = io();

const lobby = document.getElementById("lobby");
const game = document.getElementById("game");
const statusText = document.getElementById("status");
const container = document.getElementById("game-container");

let scene, camera, renderer;
let player;
let granny;
let roomCode = null;

const keys = {};
const otherPlayers = new Map();

document.getElementById("createRoom").onclick = () => {
  socket.emit("createRoom", (result) => {
    if (!result.ok) {
      statusText.textContent = result.message;
      return;
    }

    roomCode = result.code;
    statusText.textContent = "Room Code: " + roomCode;
    startGame(result.players);
  });
};

document.getElementById("joinRoom").onclick = () => {
  const code = document.getElementById("roomCode").value
    .trim().toUpperCase();

  socket.emit("joinRoom", code, (result) => {
    if (!result.ok) {
      statusText.textContent = result.message;
      return;
    }

    roomCode = code;
    startGame(result.players);
  });
};

socket.on("playerJoined", (data) => {
  if (data.id !== socket.id) {
    addOtherPlayer(data.id, data.position);
  }

  updatePlayerCount();
});

socket.on("playerMoved", (data) => {
  const other = otherPlayers.get(data.id);

  if (other) {
    other.position.set(
      data.position.x,
      data.position.y,
      data.position.z
    );
  }
});

socket.on("playerLeft", (id) => {
  const other = otherPlayers.get(id);

  if (other) {
    scene.remove(other);
    otherPlayers.delete(id);
  }

  updatePlayerCount();
});

function startGame(players = []) {
  lobby.style.display = "none";
  game.style.display = "block";

  init3D();

  players.forEach(p => {
    if (p.id !== socket.id) {
      addOtherPlayer(p.id, p.position);
    }
  });

  updatePlayerCount();
  animate();
}

function init3D() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080810);
  scene.fog = new THREE.Fog(0x080810, 10, 45);

  camera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );

  camera.position.set(0, 5, 8);

  renderer = new THREE.WebGLRenderer({
    antialias: true
  });

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );

  container.appendChild(renderer.domElement);

  const light = new THREE.HemisphereLight(
    0xffffff,
    0x222233,
    2
  );

  scene.add(light);

  const lamp = new THREE.PointLight(
    0xff1744,
    30,
    30
  );

  lamp.position.set(0, 5, 0);
  scene.add(lamp);

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({
      color: 0x25252d
    })
  );

  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Walls
  createWall(0, 2, -10, 20, 4, 0.5);
  createWall(-10, 2, 0, 0.5, 4, 20);
  createWall(10, 2, 0, 0.5, 4, 20);
  createWall(0, 2, 10, 20, 4, 0.5);

  // Local player
  player = createCharacter(0x00ffff);
  player.position.set(0, 1, 3);
  scene.add(player);

  // Granny placeholder character
  granny = createCharacter(0xff1744);
  granny.position.set(0, 1, -5);
  scene.add(granny);

  window.addEventListener("resize", resizeGame);
}

function createWall(x, y, z, w, h, d) {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: 0x444455
    })
  );

  wall.position.set(x, y, z);
  scene.add(wall);
}

function createCharacter(color) {
  const character = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.4, 0.5),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.15
    })
  );

  body.position.y = 0.7;
  character.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffccaa
    })
  );

  head.position.y = 1.65;
  character.add(head);

  return character;
}

function addOtherPlayer(id, position) {
  if (otherPlayers.has(id)) return;

  const other = createCharacter(0xff00ff);

  other.position.set(
    position.x,
    position.y,
    position.z
  );

  scene.add(other);
  otherPlayers.set(id, other);
}

function updatePlayerCount() {
  const count = otherPlayers.size + 1;
  document.getElementById("players").textContent =
    "Players: " + count;
}

window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

let lastSend = 0;

function movePlayer() {
  const speed = 0.09;

  if (keys["w"] || keys["arrowup"]) {
    player.position.z -= speed;
  }

  if (keys["s"] || keys["arrowdown"]) {
    player.position.z += speed;
  }

  if (keys["a"] || keys["arrowleft"]) {
    player.position.x -= speed;
  }

  if (keys["d"] || keys["arrowright"]) {
    player.position.x += speed;
  }

  player.position.x = THREE.MathUtils.clamp(
    player.position.x, -9, 9
  );

  player.position.z = THREE.MathUtils.clamp(
    player.position.z, -9, 9
  );

  const now = Date.now();

  if (now - lastSend > 50) {
    socket.emit("move", {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z
    });

    lastSend = now;
  }
}

function moveGranny() {
  const direction = new THREE.Vector3()
    .subVectors(player.position, granny.position);

  direction.y = 0;

  if (direction.length() > 1.5) {
    direction.normalize();
    granny.position.addScaledVector(direction, 0.015);
  }
}

function animate() {
  requestAnimationFrame(animate);

  if (!player) return;

  movePlayer();
  moveGranny();

  camera.position.x = player.position.x;
  camera.position.z = player.position.z + 7;
  camera.position.y = 5;

  camera.lookAt(player.position);

  renderer.render(scene, camera);
}

function resizeGame() {
  if (!renderer) return;

  camera.aspect =
    container.clientWidth / container.clientHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );
}
