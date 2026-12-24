# Purl

**A café's week of shifts, knitted as one piece of cloth. When someone can't make it, you see the hole.**

[![Ivo's Saturday unravels, and Bash's yarn is knitted into the hole](media/preview.webp)](https://github.com/Khaled-Karam-DEV/purl/raw/main/media/purl-promo.mp4)

**[Try it](https://purl-cloth.vercel.app)**: no account, and the demo stays in your browser.

*Click the picture to download the film (31 seconds, with sound).*

![Purl](media/purl-cover.png)

## At a glance

| | |
| --- | --- |
| **For** | A café, shop or any small team that works in shifts |
| **The problem** | Someone is ill, and the owner scrolls a group chat to find who is free |
| **Runs on** | Web, phone and desktop |
| **Built with** | React, TypeScript, Canvas, Supabase (PostgreSQL) |
| **Tested** | 44 automated checks, run on every push. [![CI](https://github.com/Khaled-Karam-DEV/purl/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Khaled-Karam-DEV/purl/actions/workflows/ci.yml) |
| **About** | A personal project, with no client behind it |

## What's in it

- **The week is one cloth.** Everyone has a colour of yarn, and a shift is as tall as it is long. A shift with nobody on it is a hole.
- **"I can't make it."** Your stitches come out one by one, and the hole opens on everyone's screen.
- **"I'll take it."** The first yes gets the shift. Someone who already works then can't take it.
- **Copy for the group chat.** One tap writes "can anyone take Saturday 8 to 14?" for you to paste.
- **Planning.** Whoever runs the place taps the plain cloth to add a shift, changes the hours, or hands it to someone else.

Left out on purpose: wages, clocking in and holidays.

## Run it

```bash
npm install
npm run dev
```

It starts on an invented café and keeps everything in your browser. Tap a ball of yarn to be that person.

## Database

Copy `.env.example` to `.env`, add your Supabase address and publishable key, turn on anonymous sign-ins, apply `supabase/migrations`, then run `supabase/seed.sql` in the SQL editor. It answers with the first link, which works once and makes you Marta, who runs the café. She makes one-time links for everyone else, and a spare for herself in case the phone is lost.

These rules are held by the database itself, not only by the app:

- nobody is ever in two places at once: an exclusion constraint, so even a direct update can't do it
- a shift goes to the first person who takes it, and saving an old form can't undo that
- you can only drop your own shift, and only the person who runs the place can plan
- a shift that has started, on the café's own clock, can't be changed
- nobody sees another café's week

## Tests

```bash
npm test             # the rules
npm run test:db      # the real migration, on Postgres in memory
npm run build && npm run preview
npm run test:ui      # in another terminal: Chrome, from 320 to 1440 wide, keyboard, less motion
```

`film/shoot.mjs` films the app one frame at a time, and `film/fps.mjs` measures how smoothly it runs.

## Good to know

- Copper Kettle and everyone in it are invented.
- The cloth is drawn on a canvas. Real buttons sit on top of it, so it works with a keyboard and a screen reader can name every shift.
- On a narrow phone the labels show first letters, so two people called Nora and Ned look alike apart from their yarn.
- A shift can't run past midnight.
- People and yarn colours are set in the database. There's no screen for adding someone yet.
- It has run on a local Supabase, with four people signed in at once. It hasn't run on a hosted project, or in Safari or Firefox.
