/** Public pages that Google Play asks for: the privacy policy, and how to delete an account. */
import type { FastifyPluginAsync } from 'fastify';
import type { Env } from '../env.js';

const escape = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>body{font:17px/1.6 system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:1.5rem;color:#2b1d12;background:#fffaf3}h1,h2{line-height:1.25}h2{margin-top:2rem}</style>
</head><body>${body}</body></html>`;

const contact = (env: Env) =>
  env.CONTACT_EMAIL
    ? `Write to <a href="mailto:${escape(env.CONTACT_EMAIL)}">${escape(env.CONTACT_EMAIL)}</a>.`
    : 'The contact address will be added here before the app is published.';

export const privacyHtml = (env: Env) => page('Gomata privacy policy', `
<h1>Gomata privacy policy</h1>
<p>Last changed: 24 December 2026</p>
<p>Gomata is an app for dairy farmers. This page says what the app keeps, why, and how you can delete it.</p>
<h2>What we keep</h2>
<ul>
<li><b>Your account:</b> name, email and language. Your password is stored only in a scrambled form that we cannot read.</li>
<li><b>Your farm:</b> farm name, village, district, and, if you write them, phone number and UPI ID.</li>
<li><b>Your records:</b> animals, milk, feed, health, income, costs, payments and udhaar, and the photos and videos you add. This includes names, phone numbers and amounts of customers and other people that you write down.</li>
<li><b>Mandi:</b> your listings, your messages with buyers and sellers, and reports of fake listings.</li>
</ul>
<p>We keep these so the app works, to back them up, and to show them on your other phones and to your family members.</p>
<h2>How the app is used</h2>
<p>The app counts which pages are opened and notes what went wrong in the app, with the app version. This is sent without your name, account, farm or anything you wrote. You can turn it off in the app under More, Help and about.</p>
<h2>Who can see it</h2>
<ul>
<li>Your farm: only you and the family members you invite.</li>
<li>Mandi listings, with the name, village, district and phone number shown in them: everyone who uses the app.</li>
<li>A buyer to whom you hand over an animal gets its health and breeding record.</li>
<li>Companies that run our database and server store the data for us. We do not sell your data and the app has no advertising.</li>
</ul>
<h2>What the app asks your phone for</h2>
<ul>
<li>Camera and photos: only when you add a photo or video.</li>
<li>Notifications: for reminders, if you allow them. Reminders are made on the phone itself.</li>
<li>Speaking instead of typing: the speech service of your phone (often Google) listens and turns it into text under its own privacy policy. We get only the text. Reading pages aloud uses the voice service of your phone.</li>
</ul>
<h2>How long, and how to delete</h2>
<p>We keep your data as long as you have an account. You can delete single records in the app at any time. You can also <a href="/delete-account">delete your account</a>. Copies in database backups disappear when those backups expire.</p>
<h2>Safety</h2>
<p>The app sends data to our server over an encrypted connection. The records on your phone are protected by the lock of your phone.</p>
<h2>Children</h2>
<p>Gomata is not made for children under 18.</p>
<h2>Questions</h2>
<p>${contact(env)}</p>`);

export const deleteHtml = (env: Env) => page('Delete your Gomata account', `
<h1>Delete your Gomata account</h1>
<h2>In the app</h2>
<ol><li>Open More, then My profile.</li><li>Press "Delete account" at the bottom.</li><li>Write your password and confirm.</li></ol>
<h2>Without the app</h2>
<p>${contact(env)} Use the email address of your account.</p>
<h2>What is deleted</h2>
<p>Your name, email and password, your own farm with all its records, photos, videos, listings and chats about them. This cannot be undone.</p>
<h2>What stays</h2>
<p>What you wrote on the farm of somebody else stays with that farm. Copies in database backups disappear when those backups expire. Page counts and error notes have no connection to you, so they cannot be found or deleted for one person.</p>`);

export const legalRoutes: FastifyPluginAsync = async app => {
  app.get('/privacy', (_req, reply) => reply.type('text/html; charset=utf-8').send(privacyHtml(app.env)));
  app.get('/delete-account', (_req, reply) => reply.type('text/html; charset=utf-8').send(deleteHtml(app.env)));
};
