# Decisions

## Assistants write data, not code or 3D models

A character is a list of shapes and colours. That makes it safe to open a file from anyone, small enough to paste, and possible for an assistant that cannot use modelling software. The cost is that some details can only be approximate.

## The format is called `botdeck-character/1`

The room began as a widget in BotDeck, and files work in both. Renaming the format would break the files that people already have.

## BotDeck has a copy of the room

`src/room` is copied, not published as a package. There are only two users of it, and both are ours. If a third appears, publish it.

This repo has the original. A test in BotDeck fails if its copy is edited, and a workflow here fails while the copy is out of date. The steps are in `AGENTS.md`.

## Plain JavaScript

The house standard is TypeScript. The room was written as JavaScript that runs in the browser, in a worker and on the command line without a build, with type files for BotDeck. Converting it would change every file for little gain to people who use it. New modules may use TypeScript.

## Its own few styles

The page is small and takes its colours from the room, so it has a short list of tokens and no interface framework. Their names match BotDeck's.

## No semicolons

The standard is to use them. The formatting matches BotDeck, so that copying `src/room` changes only what really changed.
