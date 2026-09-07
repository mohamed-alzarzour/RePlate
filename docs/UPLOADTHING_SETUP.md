# RePlate — UploadThing Configuration Guide

This guide walks you through setting up UploadThing for image uploads in the RePlate application.

---

## Step 1 — Create an UploadThing Account

1. Go to [https://uploadthing.com](https://uploadthing.com)
2. Click **"Get Started"** or **"Sign Up"**
3. Sign in with your GitHub account (recommended) or create a new account

---

## Step 2 — Create a New App

1. After signing in, you'll land on the UploadThing dashboard
2. Click **"Create a new app"**
3. Enter a name: `RePlate` (or any name you prefer)
4. Select your region (choose the closest one to your server location)
5. Click **"Create App"**

---

## Step 3 — Get Your API Keys

1. In your app's dashboard, go to **"API Keys"** (left sidebar)
2. You'll see two values:
   - **`UPLOADTHING_TOKEN`** — This is the only key you need for newer versions

   OR (for older SDK versions):
   - **`UPLOADTHING_SECRET`** — starts with `sk_live_...`
   - **`UPLOADTHING_APP_ID`** — starts with a short alphanumeric string

3. Copy these values — you'll need them in the next step

---

## Step 4 — Add Keys to Your `.env` File

Open the `.env` file in the project root:

```bash
nano /home/moha5o/Desktop/RePlate/.env
```

Add the following lines at the end of the file:

```env
# UploadThing - Image Upload Service
UPLOADTHING_TOKEN="your_token_here"
```

If you're using an older version of the UploadThing SDK that requires separate keys:

```env
UPLOADTHING_SECRET="sk_live_your_secret_here"
UPLOADTHING_APP_ID="your_app_id_here"
```

> **Important**: Replace the placeholder values with your actual keys from Step 3.

Save and close the file.

---

## Step 5 — Verify the Installation

The UploadThing packages are already installed in the project. Verify:

```bash
cd /home/moha5o/Desktop/RePlate
npm ls uploadthing
```

You should see `uploadthing` and `@uploadthing/react` in the output.

If they're missing (unlikely), install them:

```bash
npm install uploadthing @uploadthing/react
```

---

## Step 6 — Restart the Development Server

After adding the environment variables, restart your dev server:

```bash
# Stop the current server (Ctrl+C), then:
npm run dev
```

The environment variables are only loaded when the server starts.

---

## Step 7 — Test the Upload

1. Log in as a **Restaurant Owner** (e.g., `partner1@replate.com` / `password123`)
2. Go to **Restaurant Dashboard** → **Menu Management**
3. Click **"Add Item"**
4. Try uploading an image for the menu item
5. The image should upload and display a preview

### Test with other roles:

- **Profile Picture**: Log in as any user → Profile → try changing avatar
- **Restaurant Banner**: Log in as restaurant owner → Settings → try uploading a banner

---

## How It Works (Technical Overview)

The upload system is configured in three files:

### 1. Upload Route Definitions
**File**: `src/app/api/uploadthing/core.ts`

Defines three upload routes:
- `menuItemImage` — For menu item photos (Restaurant Owner + Admin)
- `profilePicture` — For user avatars (Any authenticated user)
- `restaurantBanner` — For restaurant banners (Restaurant Owner + Admin)

Each route has:
- File size limit: 4MB
- File type: Images only
- Authentication check via NextAuth session
- Role-based access control

### 2. API Route Handler
**File**: `src/app/api/uploadthing/route.ts`

Connects the upload definitions to Next.js API routes.

### 3. Frontend Components
UploadThing provides React hooks (`useUploadThing`) that handle:
- File selection
- Upload progress
- Error handling
- Returning the uploaded file URL

---

## Troubleshooting

### "Upload failed" or "Unauthorized"
- Make sure the API keys in `.env` are correct
- Make sure you restarted the dev server after adding the keys
- Check that you're logged in with the correct role

### "Invalid API key"
- Double-check that you copied the full key without extra spaces
- Make sure you're using the correct key format (token vs secret+app_id)

### Upload works locally but not in production
- Make sure the production `.env` also has the UploadThing keys
- UploadThing free tier has usage limits — check your dashboard for quota

### File too large
- Default limit is 4MB per image
- To change this, edit `src/app/api/uploadthing/core.ts` and modify `maxFileSize`

---

## UploadThing Free Tier Limits

As of 2026, the free tier includes:
- **2GB** of storage
- **Unlimited** uploads
- **100MB** max file size (we limit to 4MB per image)

For production, consider upgrading if you expect many restaurants with many menu items.

---

## Security Notes

- **Never** commit your `.env` file to Git (it's already in `.gitignore`)
- **Never** share your `UPLOADTHING_SECRET` or `UPLOADTHING_TOKEN` publicly
- The upload routes enforce authentication — unauthenticated users cannot upload
- Role checks ensure only appropriate users can upload to specific routes
