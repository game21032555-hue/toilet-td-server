# Toilet Tower Defense Multiplayer Server V1

## What's included
- WebSocket server using `ws`
- Automatic room assignment, maximum 20 players per room by default
- Room creation when all existing rooms are full
- Lobby player join/leave and position broadcasts
- Stage pad and match status broadcasts
- Trade request / accept / offer / confirm message relay compatible with the current APK protocol
- `/health` HTTP endpoint

## Deploy (Render)
1. Create a new **Web Service** and upload this project or connect its Git repository.
2. Runtime: Node.
3. Build command: `npm install`
4. Start command: `npm start`
5. Use the generated `wss://...` address in the APK's server field.

Environment:
- `PORT` is supplied by the host.
- `ROOM_CAPACITY=20` (optional).

## Important V1 limits
This is the first server foundation, not a completed MMO backend.
- The current APK authenticates and stores player inventories locally with LocalStorage. The server does not yet provide real account registration/login or cloud saves.
- Trade messages are relayed for compatibility with the existing APK. Since inventory ownership is still local, V1 cannot guarantee secure/authoritative unit transfers. Do not treat it as cheat-proof trading.
- The current APK does not yet display a room browser. V1 automatically assigns the player to an available room and creates one if needed. The room-list message is available for the next client patch.
- Developer tools, secure asset upload, model validation, and admin permissions are not enabled in V1.

## Current client protocol
- `hi` -> `room` and `join`
- `pos` -> `pos`
- `pad` -> `pad`
- `go` -> `go`
- `stat` -> `stat`
- `tr` -> `tr`

Do not expose a private admin key in the APK. Admin authorization must be verified server-side in a later release.
