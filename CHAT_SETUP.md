# Private chat setup

The chat uses Supabase for sign-in, private message storage, and live updates. Tasks and habits remain saved in each browser; chat messages sync across signed-in devices.

## 1. Create a Supabase project

Create a project at [supabase.com](https://supabase.com/). In **Project Settings → API**, copy the **Project URL** and the **publishable key** (or legacy `anon` public key).

## 2. Connect the website

Put those two values into `chat-config.js` and push the update to GitHub Pages:

```js
window.LITTLE_WINS_CHAT_CONFIG = {
  supabaseUrl: "https://your-project.supabase.co",
  supabaseAnonKey: "your-publishable-or-anon-public-key"
};
```

In Supabase Auth settings, enable email/password sign-in. Set the **Site URL** and allowed redirect URL to:

`https://moialvinekweyu.github.io/little-wins-gloria/`

## 3. Create Gloria's and Alvine's accounts

Open the live website and use **Create an account** in the Messages section. Each person should sign up with their own email and confirm it if Supabase requests confirmation. In the Supabase dashboard, open **Authentication → Users** and copy the UUID shown for each account.

## 4. Allow only those two accounts into the chat

Open `chat-schema.sql`. Replace both example UUIDs and emails with the actual account IDs and email addresses, then run the script in the Supabase **SQL Editor**. Use the exact UUIDs from **Authentication → Users**.

The database policies allow only those two account IDs to read or send messages. Do not remove the row-level security policies. Once both accounts are set up, turn off public sign-ups in Supabase Auth settings; the two existing accounts will still be able to sign in.

After running the SQL, both people should sign in again. Messages and surprises will then appear live for both of you while the app is open, and remain available when you sign back in.

The publishable/anon key is intended for browser apps; **never use a `service_role` or secret key in this website**. Access is protected by the database policies.
