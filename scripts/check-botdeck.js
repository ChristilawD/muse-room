// Checks that BotDeck's copy of the room is the same as the one here. Git gives a folder's
// contents one hash, so two folders with the same hash are the same in every file.
import { execFileSync } from 'node:child_process'

const COPY = 'src/modules/room/muse-room'
const here = execFileSync('git', ['rev-parse', 'HEAD:src/room'], { encoding: 'utf8' }).trim()

const token = process.env.GH_TOKEN
const reply = await fetch(
  `https://api.github.com/repos/paulobrien/pobdeck/git/trees/${encodeURIComponent(`main:${COPY}`)}`,
  { headers: { 'User-Agent': 'muse-room', ...(token && { Authorization: `Bearer ${token}` }) } },
)
if (!reply.ok) throw new Error(`GitHub answered ${reply.status} for BotDeck's copy.`)
const { sha: there } = await reply.json()

if (here === there) {
  console.log('BotDeck has the same room.')
} else {
  console.error(
    `BotDeck has a different room. In BotDeck, run "npm run room:update", test it and push.\nHere:  ${here}\nThere: ${there}`,
  )
  process.exitCode = 1
}
