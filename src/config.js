export const CONFIG = {
  // lane spacing matches the source map (~2.15 units between rails)
  laneWidth: 2.15,
  laneLerp: 13,

  gravity: -40,
  jumpVelocity: 13.0,
  rollDuration: 0.62,
  boardDuration: 6.0,

  startSpeed: 15,
  maxSpeed: 40,
  speedRamp: 0.5,         // units/sec added per second

  recycleBehind: 22,
  coinSpawnAhead: 200,    // distance ahead to keep coins populated

  // the source map runs along X; rotate it onto the game's -Z forward axis
  mapRotY: -Math.PI / 2,
  wallBump: 0.55,         // sideways recoil when hitting the edge wall

  playerHeight: 1.78,
  coinValue: 1,

  // train cars are ~6 long; chains make believable long trains
  trainCarLen: 6.0,

  camera: { y: 5.4, z: 9.5, look: 2.4 }
};
