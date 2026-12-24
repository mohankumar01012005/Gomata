# Putting Gomata on Google Play

Things only the owner of the app can do are marked **You**.

## Once

1. **You:** make the key that signs the app, and keep the file and passwords in a safe place outside this
   folder too. A lost key means a request to Google to replace it.

   ```
   cd mobile/android
   keytool -genkeypair -v -keystore gomata-upload.keystore -alias gomata -keyalg RSA -keysize 2048 -validity 10000
   ```

   Then write `mobile/android/keystore.properties` (both files are ignored by git):

   ```
   storeFile=gomata-upload.keystore
   storePassword=...
   keyAlias=gomata
   keyPassword=...
   ```

2. **You:** choose where the server runs. It needs Node 22 or newer, HTTPS, and a disk that is kept, for photos.
   Settings (see `server/.env.example`): `NODE_ENV=production`, `DATABASE_URL` (a separate Neon branch, not
   the one for development), `JWT_SECRET` (new, at least 32 characters), `MEDIA_DIR`, `CONTACT_EMAIL`,
   and `TRUST_PROXY=true` behind a load balancer. Run `npm run build`, `npm run db:migrate`, `npm start`.
   Login limits and login codes are kept in the memory of one process, so run exactly one.
3. Write the address of the server into `PROD_API_URL` and the help number into `supportPhone`, both in
   `mobile/src/config.ts`. `https://api.gomata.app` is a **placeholder that we do not own**: whoever owns
   that name would receive the passwords of the farmers.
4. **You:** open a Google Play developer account and create the app. Texts and the answers for the forms are
   in [store-listing.md](store-listing.md). New personal accounts must run a closed test with testers before
   the app can go public; the Play Console shows the current numbers.
5. **You:** let somebody who speaks the language read the Hindi, Telugu, Tamil and Kannada texts
   (`mobile/src/i18n/locales`). They were not written by native speakers. Animal health words matter most.
6. **You:** let a lawyer look at the privacy policy (`server/src/routes/legal.ts`, shown at `/privacy`).

## Each release

```
cd mobile
npm version patch --no-git-tag-version     # the Play version number follows from this
npm run release:check                      # address, key, server and languages
npm test; npm run typecheck; npm run lint
cd android; .\gradlew bundleRelease       # android/app/build/outputs/bundle/release/app-release.aab
```

Upload the `.aab`. Play then sends each phone only the part it needs. Keep
`app/build/outputs/mapping/release/mapping.txt` for reading Java crashes (the `.aab` contains a copy).

## End-to-end tests

They use the real release build as a second app, `com.gomata.qa`, and a server with an empty throwaway
database. Your own Gomata app and database are not touched.

```
cd server && npx tsx test/serve.ts 4100          # window 1, leave open
cd mobile && node .maestro/build.mjs             # window 2
adb install -r android/app/build/outputs/apk/release/app-release.apk
maestro test .maestro
```

`node .maestro/bigFarm.mjs` adds a farm with two years of entries, to feel the speed.

## Before the first release, by hand on a real cheap phone (2-3 GB RAM)

- [ ] Milking video plays in Mandi (the emulator cannot show this kind of video)
- [ ] "Listen" speaks in each language, "Speak" writes in each language
- [ ] A photo from the camera, a bill on WhatsApp, a UPI code read by another phone
- [ ] A reminder arrives in the morning with the app closed, also after a restart of the phone
- [ ] A whole day in airplane mode, then internet back: "Waiting to sync" becomes 0

## After the release

`cd server && npm run reports` shows crashes and which pages are used. Farmers can turn this off under Help.

## Login by SMS

Not switched on. The server part is ready (`server/src/sms.ts`): random codes, five tries, five messages an
hour for one number. **You** choose a company (each message costs money, and in India the sender name and text
must be registered under DLT rules). Then its sender is added in that file and the phone pages, which already
exist, are put into the app.
