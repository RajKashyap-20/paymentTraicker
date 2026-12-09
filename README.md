# SpendSense

SpendSense is a single budgeting application with a React web UI, an Android companion, and a small authenticated API. Transaction details and budget limits stay on the device: browser data is stored in IndexedDB and Android data in a private SQLite database. MongoDB Atlas stores account records and per-device monthly expense totals only. Amounts are represented as integer paise.

## Project structure

```text
frontend/       React dashboard and browser-local finance data
backend/        Express authentication and monthly-summary API
android-app/    Android app, local SQLite data, and opt-in SMS suggestions
java-engine/    Legacy analytics project; not used or deployed by SpendSense
```

## Run locally

Requirements: Node.js 20+, npm 10+, and a local MongoDB instance or MongoDB Atlas account. For Android development, install JDK 17 and Android SDK 35.

```powershell
npm install
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Set `MONGODB_URI` in `backend/.env` and replace `JWT_SECRET` with a random value of at least 32 characters. Then run the web app and API together:

```powershell
npm run dev
```

Open `http://localhost:5173`, register an account, and sign in. The API runs at `http://localhost:5000`. Authentication is always required; there is no guest mode.

To run Android, open `android-app/` in Android Studio and launch the `app` configuration on an Android 8+ device or emulator. The debug build defaults to `http://10.0.2.2:5000/api` for the Android emulator; debug builds allow HTTP for local development. For a physical phone, set the API URL in the app to `http://<computer-LAN-IP>:5000/api`, keep the phone and computer on the same trusted Wi-Fi, and allow the API through the computer's firewall. Production builds require HTTPS and disallow cleartext traffic.

## Data and privacy

- Web transactions and budgets are stored locally in the signed-in user's browser profile. Clearing browser site data removes those records.
- Android transactions and budgets stay in the app's private SQLite database. Uninstalling the app removes them.
- Only after sign-in, each client may sync its monthly net expense total. The server derives the account from the JWT; callers cannot select another user's account.
- MongoDB contains user registration records and monthly expense aggregates (user, client identifier, month, year, total, timestamps). It does not receive transaction descriptions, categories, merchants, payment methods, individual transaction dates, or budgets.
- Web import parsing happens in the browser. Android SMS detection handles only new incoming SMS after the user enables it and grants `RECEIVE_SMS`; it does not read the inbox or access payment apps. Suggestions are kept encrypted on the phone and require user review before being saved.
- Monthly aggregate totals from different clients are added together. The aggregate does not deduplicate a transaction that a user manually records on more than one device.

### Existing database migration

If upgrading a deployment that used the old server-stored transactions and budgets, back up MongoDB first. Configure `MONGODB_URI` in `backend/.env`, then run a dry run:

```powershell
npm run migrate:privacy -w backend
```

Review the printed counts. To retain each account's monthly net expense and permanently drop the old `transactions` and `budgets` collections:

```powershell
npm run migrate:privacy -w backend -- --apply
```

Do not run `--apply` without a verified backup. No migration of old records to a particular device is possible; the migration keeps only per-user/month totals.

## API

All routes except health require `Authorization: Bearer <JWT>`.

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/summaries/monthly-expense` accepts `clientId`, `year`, `month`, and non-negative integer `expensePaise`.
- `GET /api/summaries/monthly?month=11&year=2026`
- `GET /api/summaries/yearly?year=2026`
- `GET /api/health`

The monthly sync endpoint stores only the four supported aggregate fields (plus the authenticated user and timestamps); extra transaction fields are ignored.

## Deploy the web application and API

### MongoDB Atlas

Create an Atlas database user and network access rule, then copy the connection string for `MONGODB_URI`. Restrict access to the production API host where practical.

### Node API on Render

The root `render.yaml` deploys the Node API. Set `MONGODB_URI`, a strong `JWT_SECRET` (at least 32 characters), and `FRONTEND_URL` to the deployed web origin(s), comma-separated if needed. `JWT_EXPIRES_IN` defaults to seven days.

### React app on Vercel

Deploy `frontend/` as the Vercel project. Set `VITE_API_URL` to the public API origin ending in `/api`, then add the frontend origin to the API's `FRONTEND_URL`. Both sites must use HTTPS in production.

## Publish a downloadable Android APK

The repository includes `.github/workflows/release-android.yml`. When a GitHub Release is published, it builds a signed release APK and attaches it to that Release. You can also run the workflow manually from the Actions tab and provide an existing version tag.

Create a release keystore once and keep a secure backup; never regenerate it for later updates:

```powershell
keytool -genkeypair -v -keystore spendsense-release.jks -alias spendsense -keyalg RSA -keysize 2048 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes("spendsense-release.jks"))
```

Add these repository Actions secrets in GitHub:

- `ANDROID_KEYSTORE_BASE64`: Base64 output from the command above
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
- `SPENDSENSE_API_BASE_URL`: production HTTPS API URL ending in `/api`

The workflow has `contents: write` permission to attach assets. Ensure the repository or organization Actions policy permits that workflow permission under **Settings → Actions → General → Workflow permissions**.

To publish automatically, create a GitHub Release for a version tag such as `v1.0.0` and publish it. To run it manually, open **Actions → Android APK release → Run workflow**, select a branch, and enter the existing version tag in the `tag` input. The workflow checks out that tag, builds `android-app/`, uploads the APK as a workflow artifact, and attaches it to the Release. A release must have a valid API URL and signing secrets configured.

```powershell
git tag v1.0.0
git push origin v1.0.0
```

After pushing the tag, create and publish a GitHub Release using that tag; the release workflow runs when it is published. The signed `app-release.apk` is available under the Release's **Assets** and as an artifact on the workflow run. Preserve the same signing key for every future version so existing Android installs can update. Google Play restricts SMS permissions; check its current policy before Play Store distribution.

## Validation

```powershell
npm test
npm run build
```

The Android CI job runs `gradle -p android-app testDebugUnitTest assembleDebug`. A local Android release build requires Android SDK 35, JDK 17, the release signing environment variables, and an HTTPS API URL.

## Deployment files

- `render.yaml` — Node API deployment
- `frontend/vercel.json` — React SPA routing
- `backend/Dockerfile` — API container
- `.github/workflows/ci.yml` — backend/frontend checks and Android debug build
- `.github/workflows/release-android.yml` — signed APK publishing on GitHub Release publication or manual dispatch
