# CopperPine Lodge

A small hangout app built around voice, like the old TeamSpeak with today's polish.
One space with a channel tree: rooms, and who's in each, with a chat log under it and a simple OBS add-on.

- **Voice rooms:** up to 6 people each. Push to talk or voice activity, a volume slider
  for each person, mute and deafen, a noise filter, and join and leave sounds.
- **Chat:** a tab for the whole space and one for your room. People who join late get
  the earlier messages, and each computer keeps its own copy.
- **On a phone:** tap a room to join, and hold the Talk button in push-to-talk mode.
- **Camera and screen share** inside a voice room.
- **No accounts and no server:** everyone connects straight to each other. Free public
  relays only introduce people; voice, video and chat never pass through them.
  Add `?relay=wss://your-host` to a link to use your own relay (`npm run relay` starts one).

## OBS add-on

Click **OBS** in the toolbar, then paste a link into OBS as a **Browser** source:

- **Who's talking overlay:** names light up copper when someone talks. No sound.
- **Everyone's voice in one source:** everyone in the room except you.
- **One person, clean:** one person's voice, plus their camera or screen when they share it.

Tick **Control audio via OBS** for the ones with sound. Your own mic stays on your normal
OBS mic source, so it's never doubled.

## Install on Linux (updates itself)

```fish
sudo pacman -S --needed git nodejs npm github-cli
gh auth login
gh repo clone SuperJoeNova/copperpine-lodge ~/.local/share/copperpine-lodge
bash ~/.local/share/copperpine-lodge/scripts/install.sh
lodge
```

`gh auth login` is only needed while the repo is private. After that, open
**CopperPine Lodge** from the app menu, or run `lodge`.

While Lodge is open it checks GitHub every 2 minutes. When there's a new version it
downloads and builds it. On the connect screen Lodge reloads by itself; inside a space a
**New version ready · Reload** button shows in the status bar. Settings shows the version.

- `lodge stop` stops Lodge's background runner
- `lodge update` checks for a new version right now
- `lodge log` shows what the runner has been doing

The installed app runs at http://127.0.0.1:5180 on your own computer, so OBS links from
it work in OBS on the same computer. Invite copies the space code for friends to paste.

## Run it for development

```fish
cd copperpine-lodge
npm install
npm run dev
```

Then open http://localhost:5173. Keyboard: M mutes, D deafens, ` is push to talk (change it in Settings).

## Build for a website

```fish
npm run build
```

The `dist` folder is a plain static site (GitHub Pages works).

## Not in this version yet

- Push to talk only works while the Lodge tab is in front. The desktop app will fix that.
- A relay (TURN) server for strict networks that block direct connections.
- More than 6 people in one voice room (needs a small server).
