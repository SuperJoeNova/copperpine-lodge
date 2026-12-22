// Optional self-hosted signaling relay. Only introduces the two browsers;
// video and audio never pass through it. Run: npm run relay
// Then open the app with ?relay=ws://localhost:8787 (or wss://your-host for the internet).
import {createWsRelayServer} from '@trystero-p2p/ws-relay/server'

const port = Number(process.env.PORT || 8787)
const relay = createWsRelayServer({port})
await relay.ready
console.log(`CopperPine Lodge relay listening on ws://localhost:${port}`)
