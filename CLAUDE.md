# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Dev server with Turbopack at localhost:3000
npm run build        # Production build
npm run lint         # ESLint
npm run test         # Vitest unit tests (jsdom environment)
npm run setup        # Install deps + Prisma generate + migrations
npm run db:reset     # Reset SQLite database
```

To run a single test file: `npx vitest run src/lib/__tests__/your-test.ts`

## Environment

Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Without it, the app uses `MockLanguageModel` which returns static demo components instead of calling Claude.

## Architecture

**UIGen** is a Next.js 15 (App Router) app that lets users describe React components in natural language and see them rendered live. No files are written to disk — everything lives in an in-memory virtual file system.

### Data Flow

1. User types in `ChatInterface` → sends POST to `/api/chat/route.ts`
2. API streams responses from Claude (claude-haiku-4-5) via Vercel AI SDK
3. Claude calls two tools: `str_replace_editor` (create/edit files) and `file_manager` (rename/delete)
4. Tool calls update `VirtualFileSystem` (in-memory) via `FileSystemContext`
5. `PreviewFrame` detects changes, Babel transpiles JSX client-side, renders in sandboxed iframe using ESM imports from esm.sh CDN
6. If authenticated with a `projectId`, messages + file data are serialized to SQLite via Prisma

### Key Files

| File | Purpose |
|------|---------|
| `src/app/api/chat/route.ts` | Streaming chat endpoint; wires tools to FileSystem |
| `src/lib/file-system.ts` | `VirtualFileSystem` class — in-memory file tree |
| `src/lib/contexts/file-system-context.tsx` | React context exposing VirtualFileSystem to UI |
| `src/lib/contexts/chat-context.tsx` | Wraps Vercel AI SDK `useChat` hook |
| `src/lib/tools/str-replace.ts` | `str_replace_editor` tool: create/str_replace/insert operations |
| `src/lib/tools/file-manager.ts` | `file_manager` tool: rename/delete operations |
| `src/lib/prompts/generation.tsx` | System prompt — directs Claude to use `/App.jsx` as entry point, Tailwind CSS, `@/` import alias |
| `src/lib/transform/jsx-transformer.ts` | Babel transpile + ESM import map generation for preview |
| `src/lib/provider.ts` | Selects real Anthropic model or `MockLanguageModel` fallback |
| `src/components/preview/PreviewFrame.tsx` | Sandboxed iframe renderer |
| `src/components/editor/CodeEditor.tsx` | Monaco editor integration |
| `src/actions/` | Server actions: auth (signUp/signIn/signOut/getUser), project CRUD |
| `prisma/schema.prisma` | SQLite schema: `User` + `Project` (messages + data as JSON strings) |

### Preview System

The iframe preview works entirely client-side:
- Babel standalone transpiles JSX
- An ESM import map is generated mapping package names to `esm.sh` CDN URLs
- The iframe receives transpiled code + import map via `srcdoc`
- Local files (using `@/` prefix) are resolved within the virtual file system

### Auth

JWT sessions (7-day, httpOnly cookie) with bcrypt passwords. Anonymous users can use the app — their work is tracked in localStorage and optionally saved on sign-in.

### Commenting Complex Code

Comment the **why**, not the what. These areas warrant inline comments:

- **JSX transformer** (`jsx-transformer.ts`): explain why a specific Babel plugin order is required or why certain imports are remapped.
- **VirtualFileSystem** (`file-system.ts`): explain non-obvious tree traversal logic or edge cases in path resolution.
- **Chat route tool callbacks** (`api/chat/route.ts`): explain why a tool result is structured a certain way or why a specific streaming flush is needed.
- **Preview iframe** (`PreviewFrame.tsx`): explain sandbox attribute choices and why `allow-same-origin` + `allow-scripts` are both needed despite the security tradeoff.

Format for non-obvious logic:

```ts
// WHY: esm.sh requires bare specifiers in the import map; relative paths
// bypass the map entirely and break CDN resolution inside the iframe.
```

Avoid comments that restate the code. Skip them on straightforward CRUD, standard React hooks, and shadcn/ui wiring.

### UI Stack

Tailwind CSS v4 + shadcn/ui (new-york style, neutral base) + Radix UI primitives + Monaco editor. Path alias `@/*` maps to `src/*`.
