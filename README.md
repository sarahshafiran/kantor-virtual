# Virtual Office

A playful, pixel-style office for your [Multica](https://multica.ai) workspace. You see your people and AI agents sitting at desks, project rooms, what needs your attention, and a task board, all in one place.

![The Office: people and AI agents at their desks, a room per project, and what needs your attention](docs/screenshots/office.png)

**Why it exists.** Teams that work with many AI agents lose track quickly: which agent is working on what, what is waiting for a person, what is late, what failed. Virtual Office turns that into one picture of the whole product workflow, from planning and research to review and delivery, so a non-technical team can run agents day to day without leaving the app.

**Principles.**
- **Agents draft, people decide.** Anything that leaves the office (a WhatsApp message, a timesheet entry, a finished deliverable) goes out only after a person clicks Approve.
- **Everything in one place.** Answering an agent, approving work, stopping a stuck run, or closing the office for a holiday all happen in the app. No terminal and no issue codes.
- **Quality rules built into every agent.** Agents agree on an outline before big decks or reports, use real evidence such as screenshots, and end each task with a short summary and clear questions.

## A 25-second tour

![Walkthrough: the office, needs attention, a task with its summary and answer cards, the task board and the team](docs/walkthrough.gif)

## Screenshots

| | |
|---|---|
| ![Task pop-up with the agent's output, a summary and answer cards](docs/screenshots/task-popup.png) | ![Task board: Backlog, Ready, In progress, Needs review, Done](docs/screenshots/task-board.png) |
| **Task pop-up.** The agent's work on the left. On the right, a short summary and the agent's questions as answer cards: approve, change or reject with one click. | **Task board.** Every task by project, from Backlog to Done, with late work marked. |
| ![Team members: people and agents, workload and AI engine](docs/screenshots/team.png) | |
| **Team members.** People and AI agents side by side: how busy each one is, which projects they're on, and which AI engine each agent uses. | |

## How it works

```mermaid
flowchart TB
    P["👩‍💼 People<br/>brief, review, approve"]
    subgraph VO["🏢 Virtual Office (runs on your laptop)"]
        O["Office · Task Board · Team<br/>live picture of all work"]
        T["Task pop-up<br/>summary + answer cards"]
        R["Routines<br/>morning plan, evening review"]
    end
    subgraph M["⚙️ Multica"]
        I["Tasks, comments,<br/>schedules"]
        A["🤖 AI agents<br/>research, product, writing…"]
    end
    E["Claude / GPT<br/>on the team's laptops"]
    X["📤 Outside world<br/>WhatsApp · Taiga · OneDrive"]

    P -->|"new task or reply"| O
    O <-->|"reads & writes live"| I
    R -->|"creates tasks on schedule"| I
    I -->|"assigned"| A
    A -->|"runs on"| E
    A -->|"result + summary + questions"| I
    I --> T
    T -->|"needs a decision"| P
    P -->|"Approve"| T
    T -->|"only after approval"| X
```

1. **A person gives the work.** Create a task, chat with an agent, or let a routine create it (for example, a morning plan at 08:00 and an activity review at 15:00).
2. **An agent does it in Multica.** It runs on Claude or GPT on a team member's laptop and posts its output with a short summary and any questions.
3. **The office shows where everything stands.** Desks show who is working, waiting for review, late or failed. **Needs attention** lists what a person has to do next.
4. **A person decides.** In the task pop-up you read the summary, answer the agent's questions on cards, and approve or ask for changes. If an agent asks "may I…?", a yes sends it back to work.
5. **Only approved work leaves the office.** Drafted WhatsApp messages, Taiga timesheet entries and files are sent or saved only after the Approve click.

## What it is (and isn't)

**Virtual Office is a different window onto Multica, not a separate app with its own data.**

- Everything you see comes live from your Multica workspace: members, agents, projects, issues, comments, runtimes and notifications.
- Everything you do is written straight back to Multica: creating a task, approving work, replying to an agent, inviting someone or creating a project. Open Multica next to it and you'll see the same changes there.
- There is no database and no account to create. If you stop using Virtual Office, your workspace is exactly as it was in Multica.

Virtual Office only adds a few small conventions, all stored inside your Multica workspace as well:

| Feature | How it's stored in Multica |
|---|---|
| **Office open / closed** (pauses or resumes agent work) | workspace settings |
| **Who's in the office** | a hidden issue called `🟢 Virtual Office · who's in` |
| **Person-to-person chat** | one hidden issue per pair, titled `💬 Chat · A & B` |
| **Agent summaries and questions** | a short report-format section added to agent instructions |

Leave those hidden issues in the backlog and don't delete them. Virtual Office filters them out of its own views.

## What you need

- **A Multica account** with at least one workspace, on either:
  - **multica.ai** (the hosted service), or
  - **a self-hosted Multica server**, e.g. `multica.playdev.online`.
- **Node.js 20 or newer (LTS)** from [nodejs.org](https://nodejs.org). Works on macOS and Windows.
- **One way to sign in**, either of these:
  - **Multica Desktop** installed and signed in on the same computer (easiest), or
  - **a personal access token** from Multica (Multica web app → Settings → Tokens; it starts with `mul_`).
- **Optional:** Git, so the app can update itself.

Virtual Office runs **on your own computer** (`http://127.0.0.1:3456`). It is not hosted anywhere, and your login never leaves your machine.

## Quick start

### 1. Get the code

With Git:

```bash
git clone https://github.com/sarahshafiran/kantor-virtual.git
cd kantor-virtual
```

Or download the ZIP from GitHub (**Code → Download ZIP**), unzip it, and open a terminal in that folder.

### 2. Create your settings file

macOS / Linux:

```bash
cp .env.example .env.local
```

Windows (Command Prompt):

```bat
copy .env.example .env.local
```

Open `.env.local` in any text editor and pick your server:

| Server | `MULTICA_API_URL` | `MULTICA_APP_URL` |
|---|---|---|
| multica.ai | `https://api.multica.ai` | `https://multica.ai` |
| multica.playdev.online | `https://api.multica.playdev.online` | `https://multica.playdev.online` |
| your own server | your server's API address | your server's web address |

Then choose how to sign in:

- **With Multica Desktop:** leave `MULTICA_TOKEN` empty. The app uses the Multica Desktop login on this computer whose server matches `MULTICA_API_URL`. Make sure Multica Desktop is signed in to that server.
- **With a token:** paste your personal access token after `MULTICA_TOKEN=`. Treat it like a password: it has full access to your Multica account. Never commit `.env.local` or share it (Git already ignores it).

### 3. Start it

**The easy way:** double-click the launcher in the folder.

- **macOS:** `Buka Kantor.command`
  - If you downloaded the ZIP, first run `chmod +x "Buka Kantor.command"` once.
  - The first time, right-click → **Open** to get past the macOS security prompt.
- **Windows:** `Buka Kantor.cmd`

The launcher installs everything on first run (1–2 minutes), updates from GitHub if you used Git, then opens your browser. Keep its window open while you use the office, and close it to stop.

**The developer way:**

```bash
npm install
```

```bash
npm run dev
```

Then open http://127.0.0.1:3456.

### 4. Look around

- **Switch workspace:** use the switcher at the top of the sidebar (or set `MULTICA_WORKSPACE_ID` in `.env.local`).
- **New workspace or project:** use **＋ New workspace** in the switcher, or **＋ New project** on the Office or Task Board.

### 5. Use it on an iPad (optional)

The office keeps running on your laptop; the iPad opens it over the network, like a second screen.

1. Close the normal launcher window if it's open.
2. Double-click **`Buka Kantor untuk iPad.command`** (Mac) or **`Buka Kantor untuk iPad.cmd`** (Windows). On a Mac downloaded as ZIP, run `chmod +x "Buka Kantor untuk iPad.command"` once first.
   - If the computer asks whether Node.js may accept incoming connections, choose **Allow** (on Windows: *Private networks*).
3. In the office on the laptop, click **Open on iPad** in the menu and scan the QR code with the iPad's camera.
   No camera handy? Type the address shown in the launcher window into Safari, and enter the **access key** it shows.
4. On the iPad, tap **Share → Add to Home Screen**. The office gets its own icon and opens full screen.

Good to know:

- **Same Wi-Fi** is the simplest: the iPad must be on the same network as the laptop.
- **From anywhere:** install [Tailscale](https://tailscale.com) (free for personal use) on the laptop and the iPad and sign in to both with the same account. The **Open on iPad** pop-up then also shows a *Tailscale* QR code that works away from home, and the connection is encrypted.
- **Keep the laptop on and awake** with the launcher window open. On a Mac the iPad launcher stops it from going to sleep by itself, but closing the lid still puts it to sleep.
- **The access key** is asked once per device and remembered for a year. Every device, including the laptop, needs it while the office runs in iPad mode. It's kept in `data/akses-ipad.txt` (never committed); delete that file and restart to make a new key, which also signs out every iPad.
- On a shared or public Wi-Fi (a café, a hotel), use Tailscale: without it, the connection between the iPad and laptop is not encrypted.
- From the iPad you act as the laptop's Multica account (the person signed in on the laptop).

**Without the laptop:** to keep the office and the agents running while the laptop is off, run both on a small always-on server (VPS). Step-by-step guide (in Indonesian) for a Biznet Gio VPS: [`deploy/vps/PANDUAN.md`](deploy/vps/PANDUAN.md).

## What's inside

| Page | What it shows |
|---|---|
| **Office** | Team desks (people and agents), a room per project, the lounge, and **Needs attention**: late or at-risk tasks, to-dos for people, work to review, and failures. |
| **Task Board** | A kanban per project: Backlog → Ready → In progress → Needs review → Done. |
| **Team Members** | People and AI agents, their projects and workload. Invite someone by email, create an agent, or pick each agent's AI engine. |
| **Messages** | Chat between people in the workspace. |
| **Notifications** | Your Multica inbox: mentions, reviews and updates. |
| **Task pop-up** | The agent's output on the left. On the right: a short summary, the agent's questions as answer cards, and approve / request changes. Type `@` to mention someone. |
| **Ask Mika** (or your own manager) | A floating chat with your office-manager agent. |
| **Open on iPad** | A QR code to open this office on an iPad or phone (see step 5). |

## Optional settings (`.env.local`)

| Setting | What it does |
|---|---|
| `NEXT_PUBLIC_KANTOR_MANAGER` | Name of the agent behind the floating "Ask …" chat. Default is `Mika`. Use the exact name of an agent in your workspace. |
| `KANTOR_TIMEZONE` | Time zone for "today", due dates and late tasks. Default is `Asia/Jakarta`. |
| `MULTICA_WORKSPACE_ID` | Workspace to open first. Default is the first one. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHATS`, `TELEGRAM_BOTS` | Telegram reminders. See `setup/SETUP-TELEGRAM.md`. |

### Better agent summaries

The task pop-up works best when agents end their replies with a `## Summary` and `## Questions` section. To add that instruction to every agent in your workspace:

```bash
npm run agents:format -- --dry
```

```bash
npm run agents:format
```

The first command previews the change and the second applies it. Agents created from **Team Members** get it automatically.

## Who shows as "in the office"

A person shows as **in the office** when either:

- they have Virtual Office open, or
- their Multica Desktop or runtime is online.

Otherwise it shows when they were last seen.

## Good to know

- **Agents run where their runtime runs.** In Multica, each agent is tied to one runtime, usually someone's laptop with Multica Desktop. When that laptop is off, the agent's work waits, and the office shows "Laptop off".
- **Private runtimes:** only the owner can move agents onto a private runtime. Team Members greys those out for everyone else.
- **Roles:** some actions need workspace **owner** or **admin** rights in Multica, such as opening or closing the office and inviting people. Members can still use everything else.
- **Customizing:** the look lives in `app/globals.css` and the pixel icons in `app/pixel-icon.tsx`. If you keep a personalized copy, you can update `lib/` from this repo to get fixes without touching your styling.
- **Older Multica servers:** the app works around endpoints that self-hosted servers may not have yet.

## Troubleshooting

| You see | Try |
|---|---|
| "Not signed in to Multica on this laptop" | Sign in to Multica Desktop on the server in `MULTICA_API_URL`, or set `MULTICA_TOKEN`. Then reload. |
| `401` / `403` errors | The token is for a different server, has expired, or your role doesn't allow that action. |
| The page is blank or shows a red "Runtime Error" after updating | Stop the app (Ctrl+C or close the launcher window) and start it again. |
| The iPad can't open the address | Check that both are on the same Wi-Fi, that you started **Buka Kantor untuk iPad** (not the normal launcher), and that the computer's firewall allows Node.js. Some office and hotel networks block devices from reaching each other: use Tailscale there. |
| The iPad keeps asking for the access key | The key changed (`data/akses-ipad.txt` was deleted). Scan the new QR code or type the new key. |
| Port 3456 is already in use | Another copy is running. Close it, or start on another port with `npm run dev -- -p 3457`. |

## For developers

- **Stack:** Next.js 15 (App Router), React 19, TypeScript. All Multica calls happen server-side in `lib/multica.ts`. The token never reaches the browser.
- **Scripts:**
  - `npm run typecheck`: TypeScript check.
  - `npm run ipad`: start in iPad mode (listens on all network interfaces, guarded by the access key in `middleware.ts`).
  - `npm run penjaga:uji`: dry run of the office watchdog, which resumes paused tasks and sends Telegram reminders.
- **Other files:**
  - `.github/workflows/penjaga.yml`: optional scheduled watchdog that runs on GitHub. It needs repository secrets; see `setup/SETUP-TELEGRAM.md`.
  - `data/judul.json` (optional, not committed): friendlier titles for your own issues, as `{ "issue-id": "Title" }`. See `data/judul.example.json`.

## License

MIT. See [LICENSE](LICENSE).

### Your own office character (optional, private)
Put your animation frames in `public/me/` with a `character.json` (`people`: your name(s); `frames.idle`, optional `frames.waving`: image paths; optional `scale`, `x`, `y`, `fps`).
That folder is git-ignored, so the character only shows on your own computer; everyone else keeps the default pixel person.
