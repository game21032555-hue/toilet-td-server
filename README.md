# Toilet TD server V2 (no dependencies)
Changes from V1: developer login is checked on the SERVER only.
1. In Render: your service -> Environment -> add `DEV_PASSWORD` = a NEW password (the old one was inside earlier APKs and must be treated as leaked).
2. Redeploy. The password is never stored in the app or in this repo.
3. In the game (online): press the 🔑 button, type the password. Developer tools unlock for that session only.
Protection: wrong tries are limited (5 per connection, 8 per IP per 10 minutes). If DEV_PASSWORD is not set, developer login is disabled.
Also: stage start and live stats are sent only to players standing on the same stage pad; trades are relayed as before (not cheat-proof: inventories are still on the phones).
