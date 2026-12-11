# Bush Buddies on InfinityFree: upload guide

Everything you upload is in the `htdocs` folder. No Node, no Firebase, no Cloudflare needed.

## 1. Create the hosting and database
1. At infinityfree.com create a hosting account, then add a free subdomain (e.g. `bushbuddies.rf.gd`) or your own domain.
2. Control panel → **MySQL Databases** → create a database. Write down the **host** (looks like `sqlXXX.infinityfree.com`), **database name**, **user** and **password**.
3. Turn on the free **SSL certificate** for the domain (Control panel → Free SSL Certificates) once it is available.

## 2. Upload
1. Open your **FTP Details** in the control panel and connect with an FTP program such as FileZilla (the online File Manager works too, but FTP is easier for many files).
2. Open the `htdocs` folder on the server and delete the default files InfinityFree put there.
3. Upload **everything inside** this package's `htdocs` folder into the server's `htdocs`. Keep the structure: `index.html`, `assets/`, `api/`, `owner/`, `uploads/`, `install.php`, `.htaccess`, `robots.txt` and the logo files. Hidden `.htaccess` files must be uploaded too (turn on "show hidden files" in your FTP program).

## 3. Configure
1. In `htdocs/api/`, make a copy of `config.sample.php` named **`config.php`**.
2. Edit `config.php`:
   - `db`: host, name, user, pass from step 1.
   - `site_url`: your address with no trailing slash, e.g. `https://bushbuddies.rf.gd`.
   - `install_key`: your own long random phrase (used once).
   - `console_key`: optional extra password for the owner console. Recommended.
   - `discord`: client ID and secret, only if you want Discord login (see below). Leave blank to turn it off.

## 4. Install
1. Visit `https://YOURSITE/install.php`.
2. Enter your install key, your name, email and a strong password. This creates the tables and your **owner** account.
3. The installer deletes itself. If it says it could not, delete `install.php` from the server by hand.

## 5. First use
- Member site: `https://YOURSITE/`
- Owner console: `https://YOURSITE/owner/` (separate login: owner email + password + console key if you set one).
- In the console: Content → add your announcement and Discord invite link, upload the logo if you want to change it. Add-ons switches features on or off. Users lets you add, promote, demote, suspend, delete and reset passwords.
- Replace `htdocs/gateway-map.svg` with the real square Gateway map image (same file name, or tell me and I'll change the name).

## Discord login (optional)
Discord developer portal → New Application → OAuth2. Add the redirect `https://YOURSITE/auth/discord/callback`, then put the client ID and secret in `config.php`. The owner console never uses Discord, only email and password.

## Things to know about InfinityFree
- **No email is sent.** There is no "forgot password" email. Staff or owners reset passwords: Owner console → Users → key icon shows a temporary password to pass on. Members change their password on their Profile page. New accounts you add also get a temporary password shown once.
- **Hit limit:** the free plan allows about 50,000 requests a day. The site refreshes live data every 30 seconds, only while a tab is open and visible, using one combined request.
- **Browser check:** InfinityFree blocks anything that is not a normal browser, which is fine for this site. If a page ever shows "unexpected reply", reload it.
- **Updates:** upload changed files over the old ones. Never overwrite `api/config.php`. Your members and uploads are in the database and `uploads/`, so back up both (export the database from phpMyAdmin, download `uploads/`).
- **Owner console protection:** it has its own login, a rate limit, a console key, 8-hour sessions and is hidden from search engines. Use a long console key and a unique owner password.
- **Optional HTTPS redirect:** once SSL works, uncomment the three `https` lines near the top of `htdocs/.htaccess`.

## Not tested on InfinityFree itself
The PHP backend was tested locally against MySQL (MariaDB) and in a browser, but I have not run it on InfinityFree's servers. Discord login also depends on the host allowing outgoing connections to discord.com. If anything misbehaves, email and password login does not depend on that.
