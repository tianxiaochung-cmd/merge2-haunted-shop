# 🎃 Merge-2 Haunted Shop

A Halloween-themed merge puzzle game built with Three.js — playable in any browser, no install needed.

**🕹️ Play online:** https://tianxiaochung-cmd.github.io/merge2-haunted-shop/

---

## What is it?

You run a haunted shop. Place pieces on the 3-D battlefield, merge matching pieces into stronger towers, and fill ghost orders to earn workshop coins for the current run.

**8-tier merge chain:**
🕯️ Candle → 🎃 Pumpkin → 🦇 Bat Candy → 👻 Ghost Cookie → 🧪 Witch Potion → 🏮 Haunted Lantern → 💀 Skull Cake → 🌟 Golden Jack-o'-lantern

---

## How to play

| Action | How |
|---|---|
| Place a piece | Tap an open plot to use a free placement |
| Merge | Tap one item, then tap another of the same tier |
| Serve a ghost | Tap an item on the board, then tap a ghost customer card |
| Shelve an item in Endless | Select a piece, then press **Stock** |
| Buy the next piece | Press **Buy** to deploy the current tray piece for 12 workshop coins |
| Check the workshop ledger | Press the workshop balance in the header |
| Unlock a plot or expand the Endless shelf | Pay with workshop coins |
| Restart | Use **Play again** on the result screen |

**Tips:**
- Regular ghosts ask for tiers 1–4. VIPs ask for tiers 3–5, pay 2.5×, and leave after 45 seconds.
- Pick a decree for a shop bonus. During a night raid, use board items to repel the imps before they reach the shop.
- Classic runs start with 48 workshop coins. Each piece costs 12 and there is no purchase limit; tapping an empty unlocked plot buys a piece there, and **Buy** places it on the plot that covers the most road. Each wave pays 12 supply coins (+4 if you defeat at least half the raiders). Raid kills, each resident's first defeat and destroyed structures earn workshop coins. The shelf does not pay passive or offline income.
- Merging two equal pieces makes one stronger tower (higher tiers hit much harder). Tower kills charge Pumpkin Shock (+5, elites +10, at most +30 per wave), and offerings charge it too; tap the shopkeeper at 100% to cast it.
- Between waves a spirit asks for an offering of a given tier (T2 for waves 1–3, T3 for 4–6, T4 for 7–9, T5 after that) within 20 seconds. Its patience pauses while a raid is on. If it runs out, 1, 2 or 3 extra raiders join the next wave, and they pay no reward. Deliver in time and nothing happens.
- Workshop coins never enter the wallet. Continuing an existing Endless run restores only that run's ledger; new runs start fresh. The menu shop is closed in this build, and Blitz scores are records, not currency.
- Two tier-8 Golden Jack-o'-lanterns cannot merge further — they're the top tier.

---

## Run locally

No build step needed. Two options:

**Option A — local server (recommended, avoids file:// module restrictions):**
```bash
git clone https://github.com/tianxiaochung-cmd/merge2-haunted-shop.git
cd merge2-haunted-shop
python3 -m http.server 8080
# then open http://localhost:8080
```

**Option B — double-click:**  
Open `index.html` in Chrome or Safari to play Classic: Endless, Levels (20 levels, 7 of them timed), or Blitz. Engine, textures and audio are bundled locally in `vendor/`.

---

## Tech

- **Three.js r148** (UMD build, bundled in `vendor/`) — 3-D board, lighting, shadows, particle effects
- Vanilla JS, no framework, no build step
- `localStorage` for saves and records
- CSS flex layout, works on mobile and desktop
- [Asset credits and licenses](ASSETS-CREDITS.md)

---

## Project

Built for the **Kiroween Hackathon · Costume Contest** (Devpost submission deadline: Dec 4 2026 14:00 PT).

> Category: Costume Contest. Merge Halloween pieces, fill ghost orders, and defend a haunted shop.
