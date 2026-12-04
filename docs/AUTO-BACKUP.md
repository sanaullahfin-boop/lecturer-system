# Weekly automatic backup (free, about 15 minutes to set up once)

Every Monday at 3 am, GitHub makes a full backup of your app — the same file as
**Backup → Download Backup (.json)** — and saves it in a **private** repository that
only you can see. The newest 12 weeks are kept. It costs nothing.

You need to create three things and give them to GitHub as "secrets" (hidden settings).

## 1. A private repository for the backups

1. github.com → **+** (top right) → **New repository**.
2. Name: **classroom-backups** → choose **Private** → tick **Add a README file** → **Create repository**.

## 2. A key that lets the backup write into that repository

1. github.com → your picture (top right) → **Settings** → at the bottom of the left menu **Developer settings**.
2. **Personal access tokens → Fine-grained tokens → Generate new token**.
3. Token name: `weekly backup` · Expiration: **1 year** (GitHub emails you before it expires — then make a new one the same way).
4. **Repository access → Only select repositories →** choose **classroom-backups**.
5. **Permissions → Repository permissions → Contents → Read and write**.
6. **Generate token** → **copy** the long text that starts with `github_pat_` (it is shown only once).

## 3. A key that lets the backup read your Firebase data

1. Firebase Console → **Lecturer-System** → gear icon → **Project settings** → **Service accounts** tab.
2. **Generate new private key** → **Generate key**. A small `.json` file downloads.
3. Open it with **Notepad**, press **Ctrl+A**, **Ctrl+C**.

⚠️ This file gives full access to your data. Put it only into GitHub's secret box (next step), then **delete the downloaded file** and empty the Recycle Bin.

## 4. Give the three keys to GitHub

1. Open **github.com/sanaullahfin-boop/lecturer-system** → **Settings** → **Secrets and variables → Actions** → **New repository secret**.
2. Add these three (name exactly as written, then paste the value, then **Add secret**):

| Name | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | everything from the Firebase key file (step 3) |
| `BACKUP_REPO` | `sanaullahfin-boop/classroom-backups` |
| `BACKUP_TOKEN` | the `github_pat_…` text (step 2) |

GitHub hides secrets: nobody — not even visitors of your public repository — can see them.

## 5. Try it now

1. Repository → **Actions** → **Weekly backup** (left list) → **Run workflow** → **Run workflow**.
2. After about a minute it shows a green ✓.
3. Open **classroom-backups** → folder **weekly** → you'll see `backup-YYYY-MM-DD.json`.

## Restoring from a weekly backup

1. In **classroom-backups → weekly**, click the backup → **Download raw file** (⬇).
2. App → **Backup** → **Restore** → choose that file → **Restore from File**.

## Options

- Uploaded PDFs are **not** included (they would make the repository very big). To include them: repository **Settings → Secrets and variables → Actions → Variables → New repository variable** `BACKUP_WITH_FILES` = `yes`.
- Until the three secrets exist, the weekly job simply says "not set up yet" and does nothing.
