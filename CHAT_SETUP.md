# Name-only chat setup

The chat stores messages in Supabase so they appear on both devices while the site is open. The selected display name is saved in that browser.

## Important privacy note

This version has no password or identity check. **Anyone with the public website link can read the chat and send messages as either Alvine or Kyla.** Do not use it for private information. A name-only sign-in cannot restrict access to just two people.

## 1. Create a Supabase project

Create a project at [supabase.com](https://supabase.com/). In **Project Settings → API**, copy the **Project URL** and the **publishable key** (or legacy `anon` public key).

## 2. Connect the website

Put those values into `chat-config.js`:

```js
window.LITTLE_WINS_CHAT_CONFIG = {
  supabaseUrl: "https://your-project.supabase.co",
  supabaseAnonKey: "your-publishable-or-anon-public-key"
};
```

## 3. Create the chat table

Run `chat-schema.sql` in the Supabase **SQL Editor**. It enables public read/write access for the chat and allows the two display names `Alvine` and `Kyla`. This is necessary for name-only access and is not private.

Commit and push `chat-config.js` to publish the connection. When both people open the site, they can enter their display name, send a message, or send a message marked as a surprise. In-app alerts arrive while the site is open and connected; push notifications while it is closed are not enabled.

The publishable/anon key is intended for browser apps. Never put a `service_role` or secret key in this website.
