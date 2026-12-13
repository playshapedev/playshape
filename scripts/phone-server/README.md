# Phone server

Runs Playshape on this machine so you can use it from your phone over
[Tailscale](https://tailscale.com). The server listens on `127.0.0.1` only and
asks for a passcode; Tailscale publishes it to your own devices over HTTPS.

## One-time setup

1. Install Tailscale on this machine and sign in, then let your user manage it:

   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up
   sudo tailscale set --operator=$USER
   ```

   Install the Tailscale app on your phone and sign in with the same account.

2. Install the service (builds the app into its own worktree and starts it):

   ```bash
   scripts/phone-server/install.sh            # deploys origin/master
   ```

3. Choose the passcode (at least 8 characters; typing is hidden):

   ```bash
   pnpm set-passcode
   ```

4. Publish it to your tailnet:

   ```bash
   tailscale serve --bg 3210
   tailscale serve status                     # shows the https://….ts.net address
   ```

Open that address on your phone and sign in.

## Day to day

| Task | Command |
|---|---|
| Deploy the latest master | `scripts/phone-server/deploy.sh` |
| Deploy a branch | `scripts/phone-server/deploy.sh origin/<branch>` |
| Status / logs | `systemctl --user status playshape` · `journalctl --user -u playshape -f` |
| Change the passcode (signs every device out) | `pnpm set-passcode` |
| Stop publishing | `tailscale serve --https=443 off` |

## Where things live

| What | Path |
|---|---|
| Settings | `~/.config/playshape/server.env` |
| Running build (git worktree) | `~/.local/share/playshape/app` |
| Data (database, uploads, `auth.json`) | `~/.local/share/playshape/data` |
| systemd unit | `~/.config/systemd/user/playshape.service` |

## Security notes

- Without `PLAYSHAPE_AUTH=1`, a production server refuses to listen on anything but loopback.
- Only a scrypt hash of the passcode is stored. Five wrong passcodes in 15 minutes lock login for 15 minutes, for everyone: anyone who can reach the server could keep new sign-ins locked out, but devices already signed in keep working (sessions last 30 days).
- Sessions last 30 days. Signing out, or setting a new passcode, ends them on the server.
- API keys are write-only: the app never sends them back to the browser.
- Don't use `tailscale funnel`: that would publish the app to the public internet.
