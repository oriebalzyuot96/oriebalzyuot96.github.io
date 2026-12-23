---
layout: ../../layouts/Blog.astro
title: "One Monorepo for Web and Mobile: Nx, Shared Code, and Renaming a Field Without Breaking Old Apps"
description: "How to organise an Angular web app and a React Native app in one monorepo: what Nx gives you, when plain TypeScript paths are enough, what to share, folder rules that hold, and how to rename an API property safely when users haven't updated the app."
date: "2026-12-23"
readTime: "14 min read"
cover: "/assets/blog/nx-monorepo-web-mobile/cover.png"
---

# One Monorepo for Web and Mobile: Nx, Shared Code, and Renaming a Field Without Breaking Old Apps

*A web app and a mobile app that copy each other's code will drift apart. Putting them in one repository fixes that, but it also hides a trap: the web updates in minutes, and phones don't. Here's how I handle both.*

<figure>
<img src="https://oriebalzyuot96.github.io/assets/blog/nx-monorepo-web-mobile/cover.png" alt="Cover: One monorepo for web and mobile, showing an Angular web app and a React Native app that both use one shared package" width="1400" height="788">
</figure>

I recently reorganised a product with an Angular web app and a React Native (Expo) app. Both talked to the same API and had the same features. The mobile app had started as a port of the web app, so most of its non-visual code was a copy.

When I compared the two, hundreds of files sat at the same path in both apps. About half were still identical. About a quarter had quietly changed on one side only, and that quarter was the real problem: the API had added new notification types, the web app knew them, and the mobile app didn't.

This article covers what I'd do about it: what Nx offers, when you don't need it, what to share, and how to change a shared contract when some users are still on last year's app.

**TL;DR**
- **Share contracts and rules, not screens.** API types, enums, validation, calculations and translations belong in one place. Templates and native views don't.
- **Nx earns its place when you have several projects or slow CI.** For two apps and one shared folder, TypeScript `paths` can be enough.
- **Write the boundaries down as lint rules.** A folder structure that nobody checks lasts about a month.
- **Never rename an API field in one step.** Add the new name, support both, then remove the old one when old app versions are gone.
- **An over-the-air update helps, but it doesn't reach everyone.** Your API still has to work with the old app.

## 1. What Nx actually gives you

Nx is a tool that understands the projects in a repository and how they depend on each other. It doesn't replace Angular's or Expo's build. It decides what to run, in which order, and what it can skip.

Four features matter most for a web and mobile repository:

| Feature | What it does | Why it helps |
|---|---|---|
| Project graph | Maps which project uses which | You can see that a shared change touches both apps |
| `nx affected` | Runs tasks only for what a change can affect | A web-only change doesn't build mobile |
| Task caching | Reuses the result when the inputs haven't changed | The second lint or test run is close to instant |
| Module boundaries | An ESLint rule about who may import whom | The structure survives busy weeks |

You can add it to an existing repository:

```bash
npx nx@latest init

# Later, when you want generators for each framework
npx nx add @nx/angular
npx nx add @nx/expo

npx nx g @nx/angular:app apps/web
npx nx g @nx/expo:app apps/mobile
npx nx g @nx/js:lib libs/shared
```

In CI, one line replaces "build everything, always":

```bash
npx nx affected -t lint test build --base=origin/main
```

Caching is set per task in `nx.json`:

```json
{
  "targetDefaults": {
    "build": { "cache": true },
    "test": { "cache": true },
    "lint": { "cache": true }
  }
}
```

Cache only tasks that give the same output for the same input. A deploy or a store upload must never be "restored from cache".

## 2. Do you need Nx? An honest answer

On the project above, I **didn't** add Nx. There were two apps, one shared folder and a small team, and each app needed its own lock file so that React Native and Angular dependencies stayed apart. Plain TypeScript `paths` did the job:

```json
{
  "compilerOptions": {
    "paths": {
      "@acme/shared/*": ["../packages/shared/src/*"]
    }
  }
}
```

No publishing, no version numbers, no separate build. Each app compiles the shared source as if it were its own.

This is how I choose:

| Your situation | What I'd use |
|---|---|
| Two apps, one shared folder, one team | TypeScript `paths` |
| A few packages, some with their own dependencies | npm or pnpm workspaces |
| Several apps and libraries, slow CI, more than one team | Nx (or Turborepo for a lighter task runner) |
| Teams that must deploy parts of one web page separately | [Micro-frontends](https://oriebalzyuot96.github.io/blog/micro-frontends-2026/), after the monorepo |

Starting simple costs you nothing later. If the folders and import rules are already clean, adding Nx is mostly configuration.

**Two things to check with React Native.** First, Metro has to be able to see the shared code. Since SDK 52, Expo configures Metro for workspaces automatically, and its guide says to delete the old manual settings. If your shared folder is *not* a workspace package, test this carefully, because you may still have to tell Metro to watch it. Second, keep a single version of React Native in the repository, and a single version of React in each app. Expo doesn't support several React Native versions in one monorepo.

## 3. What to share, and what to leave alone

<figure>
<img src="https://oriebalzyuot96.github.io/assets/blog/nx-monorepo-web-mobile/structure.png" alt="Monorepo structure: the web app and the mobile app each have features, shared UI and core layers, and both depend on one shared package with api, logic, data and i18n folders. The shared package imports nothing from the apps." width="1800" loading="lazy">
<figcaption>Imports point one way: from the apps to the shared package, never back.</figcaption>
</figure>

```
repo/
├── packages/shared/src/
│   ├── api/      # enums, models and endpoints: what the server sends
│   ├── logic/    # rules, calculations, validation
│   ├── data/     # fixed lists: countries, icon names, limits
│   └── i18n/     # en.json, ar.json
├── web/          # Angular: core/, shared/, features/
└── mobile/       # Expo: app/ (routes only), src/core, src/shared, src/features
```

The question I ask for every file is short:

1. **Does it describe what the API sends?** Put it in `api/`.
2. **Is it a rule that both apps need?** Put it in `logic/`.
3. **Is it used by only one app?** Leave it in that app, even if it looks reusable. Share it when the second app needs it, not before.
4. **Does it draw something?** Never share it. An Angular template and a React Native view are different by nature.

When two copies of a file disagree, **don't compare them with each other. Compare them with the API.** One of them is wrong, and sometimes both are.

**Keep frameworks out of the shared package.** If shared code needs state, pass it in, or import signals from one alias that each app points at its own framework. The shared package then never imports Angular, React or anything from the browser.

```ts
// packages/shared/src/logic/filter.store.ts
import { computed, signal } from '@acme/runtime'; // each app maps this alias

export class FilterStore {
  readonly search = signal('');
  readonly active = computed(() => this.search().trim().length > 0);
}
```

## 4. Rules that keep the structure alive

Everyone agrees with a folder structure on the day it's introduced. A check in CI is what keeps it.

With Nx, tag each project and say who may depend on whom:

```js
// eslint.config.mjs
'@nx/enforce-module-boundaries': ['error', {
  depConstraints: [
    { sourceTag: 'scope:web', onlyDependOnLibsWithTags: ['scope:web', 'scope:shared'] },
    { sourceTag: 'scope:mobile', onlyDependOnLibsWithTags: ['scope:mobile', 'scope:shared'] },
    { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
  ],
}]
```

Without Nx, ESLint's `no-restricted-imports` or a small script gives you most of it. The rules I enforce:

- **One direction:** `features → shared UI → core → shared package`.
- **Features don't import each other.** If two features need the same thing, it moves down a level.
- **No duplicates:** the check fails if an app adds a file that already exists in the shared package.
- **No vague folders** such as `helpers`, `misc` or `common2`, and no folder for a single file.
- **The same feature names in both apps,** so anyone can find the mobile version of a web page.

Move the code in small steps: link the folder, move **one** file, build both apps all the way to production, and only then move the rest. A type check isn't enough. A mobile app can pass every type check and still fail to bundle.

## 5. The trap: renaming a property when users don't update

Now both apps share one `User` type. Someone renames `fullName` to `displayName`, the compiler finds every use in both apps, the tests pass and you deploy. It feels perfectly safe.

It isn't. The compiler checked the code **in your repository**. It can't check the app that's already installed on someone's phone. That app still asks for `fullName`, and it may keep asking for a year.

First, work out which kind of property you're renaming:

| What you rename | Does it affect old app versions? |
|---|---|
| A component prop or a local variable | No. It ships inside the bundle, so just rename it. |
| A field in an API request or response | **Yes** |
| A value saved on the phone | **Yes**, when the new app reads old data |
| A push notification payload or deep link parameter | **Yes** |
| An enum value the server sends | **Yes** |
| A property of a native module | Only the build matters: it needs a new store release |

For everything marked "yes", use **expand and contract**: add the new name, support both for a while, then remove the old one.

<figure>
<img src="https://oriebalzyuot96.github.io/assets/blog/nx-monorepo-web-mobile/rename-timeline.png" alt="Expand and contract in four steps: today the API sends fullName; expand, the API sends both fullName and displayName; migrate, the new app reads displayName while old apps still read fullName; contract, fullName is removed after old versions are gone" width="1800" loading="lazy">
<figcaption>The old name goes last, and only when the numbers say it can.</figcaption>
</figure>

### Step 1: the API supports both names

Do this first, before any app changes. The response carries both names:

```json
{
  "id": 42,
  "fullName": "Sara Ahmad",
  "displayName": "Sara Ahmad"
}
```

**Requests matter too,** and this is the half people forget. An old app will keep *sending* `fullName`. Accept both, prefer the new one, and save them in the same place:

```ts
const displayName = body.displayName ?? body.fullName;
```

Don't keep two database columns that can disagree. Two names on the wire, one value in storage.

### Step 2: the app reads the new name in one place

Don't scatter `user.displayName ?? user.fullName` across forty screens. Translate the API's shape into your own at the edge, once:

```ts
// packages/shared/src/api/user.mapper.ts
interface UserDto {
  id: number;
  displayName?: string;
  /** @deprecated Remove when the minimum app version is 3.4.0. */
  fullName?: string;
}

export interface User {
  id: number;
  displayName: string;
}

export function toUser(dto: UserDto): User {
  return { id: dto.id, displayName: dto.displayName ?? dto.fullName ?? '' };
}
```

Screens only ever see `User`. The next rename changes one file, and the shared package gives web and mobile the same mapper. The fallback also protects you if the API is rolled back.

### Step 3: migrate what's saved on the phone

After an update, the new code opens data that the old code wrote. Store a version number with it:

```ts
const STORAGE_VERSION = 2;

export function readProfile(raw: string | null): Profile | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved.version === STORAGE_VERSION) return saved.data;
    // Version 1 had no version number: the profile was saved on its own.
    const { fullName, ...rest } = saved;
    return { ...rest, displayName: fullName ?? '' };
  } catch {
    return null; // unreadable: fetch it again instead of crashing
  }
}

export function writeProfile(data: Profile): string {
  return JSON.stringify({ version: STORAGE_VERSION, data });
}
```

If it's only a cache, deleting it and fetching again is simpler. Never do that with a draft the user wrote.

### Step 4: know who is still on the old version

Send the app version with every request, so you decide with numbers and not by feeling:

```ts
import * as Application from 'expo-application';

headers['X-App-Platform'] = Platform.OS;
headers['X-App-Version'] = Application.nativeApplicationVersion ?? 'unknown';
```

This is the version from the store. If you also ship over-the-air updates, send the update ID too, because two phones with the same store version can run different JavaScript.

### Step 5: remove the old name

Remove `fullName` when old versions are almost gone, or when they can no longer open the app. For the second case you need a **minimum version check**. The server returns the lowest version it supports, and the app compares the two when it starts:

```ts
export function isBelow(current: string, minimum: string): boolean {
  const a = current.split('.').map(Number);
  const b = minimum.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}
```

Compare the parts as numbers. As text, `"3.10.0"` comes before `"3.9.0"`.

> **Ship this check in your very first release.** An app that was published without it can never be told to update. It's the one feature you can't add later for the users who need it.

Use it in two levels: a **soft** message that can be dismissed for most releases, and a **hard** screen that blocks the app only for security problems or a contract you truly can't support. On Android, Google Play's in-app updates have the same two levels, called *flexible* and *immediate*. Before you turn on the hard screen, make sure the new version is really available in every country and store you serve.

## 6. "Can't I just send an over-the-air update?"

Often, yes, and it makes the waiting time much shorter. With Expo's EAS Update you can replace the JavaScript and the assets without a store release. But know its limits:

| Change | Over-the-air update | New store release |
|---|---|---|
| Read a renamed API field | ✅ | |
| Fix text, styles or screen logic | ✅ | |
| Add or upgrade a native module | | ✅ |
| Change permissions, the icon or the Expo SDK | | ✅ |

- **It only reaches matching builds.** Each build has a *runtime version*, and an update is delivered only to builds with exactly the same one. Users on an older runtime get nothing.
- **It isn't instant.** By default the app checks when it launches, downloads in the background and uses the update on the *next* start.
- **Some phones are offline,** or haven't opened the app for months.

So an over-the-air update moves most people quickly. It doesn't replace the API supporting both names.

Set the runtime version from a policy, so nobody has to remember to change it:

```json
{
  "expo": {
    "runtimeVersion": { "policy": "fingerprint" }
  }
}
```

`fingerprint` calculates it from the native side of the project. `appVersion` uses your version number, which is easier to read, but then you must raise the version whenever native code changes.

## 7. Small habits that prevent the next emergency

- **Adding is safe, renaming and removing are not.** Before you rename, ask whether the better name is worth months of supporting two.
- **Expect enum values you don't know.** Map anything unknown to a default. An old app must not crash because the server learned a new notification type.
- **Make new request fields optional on the server.** Old apps will never send them.
- **Never reuse an old name with a new meaning.** That bug has no error message.
- **Keep an old response as a test.** Save a real one from the last supported version and run the current mapper on it in CI.
- **Write the removal condition next to the code,** like the `@deprecated` note above. "Temporary" with no condition means forever.
- **Release in this order:** API, then web, then mobile, then the clean-up.

## 8. What I'd do

- ✅ **Two apps, one small team:** one repository, a shared folder, TypeScript `paths`, and an import check in CI.
- ✅ **Growing projects or slow pipelines:** add Nx for `affected`, caching and module boundaries. The folders stay the same.
- ✅ **Share contracts, rules and translations.** Keep every screen native to its platform.
- ✅ **Treat the API as a public contract,** because an installed app is a client you don't control.
- ✅ **Rename in steps:** support both, read through one mapper, migrate saved data, measure, then remove.

A monorepo lets you change the web app, the mobile app and their shared code in one commit. Just remember that your users don't install commits. They install versions, and some of them are happy with the old one.

**Further reading**
- [Nx: enforce module boundaries](https://nx.dev/docs/features/enforce-module-boundaries)
- [Nx: run only what's affected](https://nx.dev/docs/features/ci-features/affected)
- [Expo: working with monorepos](https://docs.expo.dev/guides/monorepos/)
- [Expo: runtime versions and updates](https://docs.expo.dev/eas-update/runtime-versions/)
- [Android: in-app updates](https://developer.android.com/guide/playcore/in-app-updates)

---

## About the author

**Orieb Alzyuot** (عريب الزيوت) is a Senior Front-End & UI/UX Engineer based in Amman, Jordan, with 6+ years of experience building government, fintech, HR and enterprise products used every day. Her work includes:
- Angular from AngularJS to v22 with Signals;
- React and React Native apps that share business logic with the web;
- custom design systems with multiple themes and accessibility modes;
- native-feeling Arabic RTL;
- AI-assisted engineering with Cursor and Claude Code.

**Open to** senior and lead front-end roles, contracts and freelance work, remote or with relocation.

**Find me here:**
- 🌐 Portfolio: https://oriebalzyuot96.github.io
- 📄 CV (PDF): https://oriebalzyuot96.github.io/Orieb-Alzyuot-CV.pdf
- 💼 LinkedIn: https://www.linkedin.com/in/orieb-alzyuot996
- 🐙 GitHub: https://github.com/oriebalzyuot96
- 💡 Stack Overflow: https://stackoverflow.com/users/13313528/orieb-alzyuot
- ⚡ StackBlitz: https://stackblitz.com/@oriebalzyuot96
- 🖊️ CodePen: https://codepen.io/oriebalzyuot96
- ✉️ Email: alzuotorieb9999@gmail.com

*If this helped, follow me on Medium for more on design systems, accessibility, Angular, React and front-end architecture.* 💜
