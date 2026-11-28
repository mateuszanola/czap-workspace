# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One primary user: an electrical engineer who runs CZAP Engenharia (czap.com.br). She is an expert in power systems and SKM PowerTools, and a complete beginner with terminals and programming. She uses the app every working day on a Windows PC, switching between a laptop screen (1366 to 1920 px) and a large external monitor. Her brother sets up and maintains the app.

## Product Purpose

A branded Windows desktop app that puts Claude Code to work in her project folders without her touching PowerShell. She uses it to:
- analyze SKM reports (load flow, short circuit, arc flash, coordination)
- generate technical memorials
- extract datasheet parameters into spreadsheets
- review spreadsheets

Success means she opens it every morning, asks for things in plain Portuguese, approves or denies what Claude wants to do, and never feels lost.

## Positioning

This is not a generic terminal or chat client. It is the real Claude Code, in her own workspace folder, wrapped with:
- one-click shortcuts for her engineering routines
- a chat-style message box
- per-conversation model choice
- automatic cleanup of anything temporary

## Operating Context

- Windows 10/11, with Claude Code already installed and logged in, and Git for Windows installed.
- She picks one root work folder that contains client and project subfolders, and Claude always starts there.
- Her files are SKM exports (CSV/TXT/XML), Excel spreadsheets, PDFs and datasheets.
- The global skill `skm-powertools-helper` is installed.
- Several conversations run at once in tabs, and she can open extra windows.

## Capabilities and Constraints

- Electron, xterm.js and node-pty. Each tab is a real `claude` process. The app never calls models itself, so it adds no token cost.
- Message box (chosen 2026-11-27): she types in a normal text field. Enter sends, Shift+Enter adds a new line. There are buttons to attach a file and to answer permission prompts. The terminal stays visible as the conversation view, and its keyboard still works underneath.
- Per-tab model choice: Haiku (cheap), Sonnet (default) and Opus (expensive).
- Shortcuts are editable inside the app. A `{arquivo}` placeholder opens a file picker.
- Cleanup:
  - The app cache and Claude temp folders are deleted on close.
  - Conversation history is deleted on close by default, with a toggle to keep it.
  - A manual cleanup screen is available.
  - Skills, login, settings, memory and work files are never touched.
- Claude Code's own UI text is English. The app UI and Claude's replies are Brazilian Portuguese.

## Brand Commitments

- Name: CZAP Engenharia. The app is called "CZAP Workspace".
- Logo: `renderer/logo.svg`, the CZAP wordmark (dark letters, orange Z bars) without the "Engenharia" line, traced to vector from the original `renderer/logo.png` (kept as the source raster; `logo-czap.png` is the cropped raster). The app header shows the wordmark only.
- Brand colors from the site: orange `#FFB400`, near-black, white.
- Site fonts: Open Sans and Roboto Slab.
- All UI copy is in pt-BR.

## Evidence on Hand

- Logo: `renderer/logo.png` (280x45, small raster).
- App icon: `build/icon.png`.
- There are no testimonials or usage data, and none should be invented.

## Product Principles

1. She should never need to know what a terminal is. Every common action is a visible, labeled control.
2. Nothing irreversible happens silently. Originals are never overwritten, and destructive actions confirm first.
3. Make the cheap path the easy path. Sonnet is the default, and fresh or compacted conversations are one click away.
4. Leave no trace. Temporary data disappears when the app closes.
5. The brother maintains it. Prefer few files and plain code.

## Accessibility & Inclusion

- Readable at laptop sizes: adjustable font size (Ctrl + / Ctrl −, and in Settings).
- Keyboard shortcuts mirror Windows conventions.
- Clear focus states.
