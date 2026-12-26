# Overburn

A fast 2D jetpack shooter that runs in the browser. Your jetpack and your gun burn the same tank of fuel, so every shot costs you flying time. Play alone against bots, or online with up to five friends.

**Play it: https://logn1602.github.io/overburn/**

You need a keyboard and a mouse. There is nothing to install.

## How to play

- Flying burns fuel. So does every shot.
- The tank only refills while you stand on something.
- A kill gives you 30% of the tank back right away.
- Every 20 seconds the edges of the arena break off. The minimap shows what goes next.
- You are out when your health is gone or when you fall off the bottom.
- The last one standing wins. If the last island goes too, whoever falls last wins.

Crates drop from the top. The first one you pick up has a rocket launcher in it, the ones after that give you health. Fire a rocket at the ground under you and it throws you up for less fuel than flying there.

| Key | What it does |
|---|---|
| A, D | Move |
| W or Space | Jetpack (hold) |
| Mouse | Aim |
| Left click | Shoot (hold) |
| Q | Swap weapon |
| E | Punch, which costs no fuel |
| S | Drop through a platform |
| P or Esc | Pause. Online it opens a menu and the fight goes on |
| M | Mute |
| L | Low effects for slower computers, on the title, lobby and pause screens |

## Online

1. One player presses **Host Game** and sends the others the link or the five letter code.
2. The others open the link, or press **Join Game** and type the code.
3. The host picks how good the bots are and whether they fill the empty slots, then presses **Start**.

Up to six can play. Anyone who joins during a round waits in the lobby for the next one. The fight runs on the host's computer, so when the host leaves, the game is over for everyone.

Players connect straight to the host. The free PeerJS server only helps them find each other. Two things follow from that:

- The host and the players can find out each other's IP address, so share the code with people you know.
- Some networks block direct connections, mostly in offices and at schools, and sometimes on phone data. There is no relay server to get around that, so if someone cannot join, try another network.

## Run it on your own computer

    python3 -m http.server 8000

Then open http://localhost:8000. To try online play by yourself, open it in two tabs, host in one and join in the other.

There is no build step. `index.html` is the game, `online.js` is online play and `config.js` holds the numbers you can tune.
