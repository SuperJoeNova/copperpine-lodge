# CopperPine Lodge

A small hangout app built around voice, like the old TeamSpeak with today's polish.
One space with a channel tree: rooms, and who's in each, with a chat log under it and a simple OBS add-on.

- **Voice rooms:** up to 6 people each. Push to talk or voice activity, a volume slider
  for each person, mute and deafen, a noise filter, and join and leave sounds.
- **Chat:** a tab for the whole space and one for your room. People who join late get
  the earlier messages, and each computer keeps its own copy. Send pictures and files (up to 25 MB)
  with the paperclip, by pasting, or by dropping them on the chat. React with an emoji, and type `@`
  to mention someone. **Settings** can show a notice for new messages, or only @mentions, while
  Lodge is in the background.
- **Owner tools:** whoever made a space owns it. Click someone to mute them for everyone, kick them
  (out for 5 minutes) or ban them (out until you let them back in). Click the space name to set a
  password: people already inside stay in, newcomers need it. The owner's powers live on the
  computer that made the space.
- **Dropped connections:** Lodge reconnects by itself. A bar shows while it's trying, others see
  "lost their connection", and chat you missed comes back. If it can't get through, **Rejoin now**
  puts you back in your room.
- **On a phone:** tap a room to join, and hold the Talk button in push-to-talk mode.
- **Camera and screen share** inside a voice room, both at once if you like. Screen shares carry sound
  when you switch on **Share audio** in the picker (a browser tab's sound everywhere, the whole
  computer's sound on Windows). **Settings → Camera** has background blur, brightness, picture size
  and which camera to use, with a preview. Blur runs on your own computer.
- **No accounts and no server:** everyone connects straight to each other. Free public
  relays only introduce people; voice, video and chat never pass through them.
  Add `?relay=wss://your-host` to a link to use your own relay (`npm run relay` starts one).

## On Windows, Mac or Android

Open https://superjoenova.github.io/copperpine-lodge/ in Chrome or Edge. To keep it as an
app, press **Install app** on the connect screen (or the install icon in the address bar).
Lodge then has its own window, icon and Start menu entry, and updates itself like the web
version does.

## Profiles and looks

Click **Profile** (in the toolbar, or on the connect screen) to dress up Lodge, old MySpace style.
No code needed for most of it:

- **Look:** seven ready-made looks (CopperPine, Midnight, Glitter 2006, Terminal, Paper, Ocean,
  Arcade) with an Undo, your own colors (each says what it colors), font, text size, rounded
  corners, and see-through sliders for the panels and the top and bottom bars (0% is solid).
- **Background:** patterns (dots, stars, hearts, checkerboard and more) or your own picture.
  Small animated GIFs keep moving.
- **Chat text:** how your messages look in chat only: font, color, size, bold, italic, glow and
  your name color. Plus the chat area's color, picture and see-through.
- **Cursor:** seven cursors drawn in your highlight color, or your own picture, plus a trail
  (sparkles, stars, hearts or bubbles).
- **Card and banner:** a profile picture, a status line, a short intro, and a banner (your own
  picture or two colors) with its own see-through slider.
- **My page:** a full profile page people open by double-clicking your name. Build it from
  sections you can add, move and remove: rich text (bold, colors, sizes, fonts, links and
  effects like scrolling, blinking and rainbow text), a video (YouTube, Vimeo, Twitch,
  Streamable), a profile song (Spotify, SoundCloud, YouTube), pictures, links and a details
  table. Sections fold shut so the list stays short, and clicking a part of the preview opens
  it. Pick one or two columns. Under **Page colors and see-through** the page can have its own
  background, section box, title bar, text, link and name colors, each with "Own color" ticked,
  and see-through sliders for the background, the boxes and the title bars.
- **Advanced:** your own CSS for anything else, and separate CSS for your profile page. It only changes the app window, pictures
  must be pasted in as `data:` links, nothing is loaded from the internet, and the toolbar
  and Settings always stay usable.

A space you start wears your look for everyone who joins, and changes when you change it.
Guests can switch to their own look under the space info, in Settings, or with
**Ctrl+Shift+L**. **Save to a file** and **Load from a file** move a profile to another
computer or share it with a friend. Your profile stays on your own computer; your page and
its pictures go straight to the people in your space when they open it.

Videos and songs on profile pages load from those sites. Anyone can turn them into a Play
button, or stop songs from starting by themselves, in Settings.

## OBS add-on

Click **OBS** in the toolbar, then paste a link into OBS as a **Browser** source:

- **Who's talking overlay:** names light up copper when someone talks. No sound.
- **Everyone's voice in one source:** everyone in the room except you.
- **One person, clean:** one person's voice, plus their screen (with its sound) when they share one, or else their camera.

In a space with a password, copy the links after the password is set (they carry proof that you
know it, not the password itself), and copy them again if it changes.

Tick **Control audio via OBS** for the ones with sound. Your own mic stays on your normal
OBS mic source, so it's never doubled.

## Install on Linux (updates itself)

```fish
sudo pacman -S --needed git nodejs npm
git clone https://github.com/SuperJoeNova/copperpine-lodge ~/.local/share/copperpine-lodge
bash ~/.local/share/copperpine-lodge/scripts/install.sh
lodge
```

After that, open **CopperPine Lodge** from the app menu, or run `lodge`.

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
- A ban follows a person's browser, so someone could come back from another browser or a private
  window. Set a password to stop that.
