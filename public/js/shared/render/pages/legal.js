// Legal pages: terms of use, privacy policy, legal notice, how points work
import { esc } from '../core.js';

export default function legalPages(ctx) {
  const { GAME, fr, suffix, crumb, h, tr, longDate, L, SITE } = ctx;

  // Values come from the server configuration (.env); placeholders are highlighted until they are filled in
  const v = (val) => (/^\[.*\]$/.test(val) ? `<span class="ph">${esc(val)}</span>` : esc(val));
  const mail = (m) => (/^\[.*\]$/.test(m) ? v(m) : `<a href="mailto:${esc(m)}">${esc(m)}</a>`);
  const legalPage = (title, description, path, body, frTitle) => ({
    title: `${fr && frTitle ? frTitle : title}${suffix}`, description, crumbs: [crumb(fr && frTitle ? frTitle : title, h(path))], noindex: fr,
    html: `
  <div class="page-head"><div><h1>${fr && frTitle ? frTitle : title}</h1><p>${tr('Last updated', 'Dernière mise à jour')} : ${longDate(L.updated)}</p></div></div>
  ${fr ? `<div class="notice">Ce document n’existe qu’en anglais, qui est la version de référence. <a href="${path}">Ouvrir la version anglaise</a></div>` : ''}
  <article class="card legal">${body}</article>`,
  });

  const terms = () => legalPage('Terms of Use', `Terms of Use of ${SITE}, the Mario Kart 8 Deluxe time trial leaderboard.`, '/terms', `
  <h2>1. Purpose</h2>
  <p>These Terms of Use govern access to and use of <b>${esc(L.siteName)}</b> (${esc(L.siteUrl)}), a free, unofficial, community-run leaderboard for Mario Kart 8 Deluxe, Mario Kart World (Nintendo Switch 2), Mario Kart 8 (Wii U), Mario Kart 7 (Nintendo 3DS), Mario Kart DS (Nintendo DS) and Mario Kart Wii (Wii) time trials (the "Site"), published by ${v(L.owner)} (the "Publisher").</p>
  <h2>2. Acceptance</h2>
  <p>By browsing the Site you agree to these Terms. Submitting a time requires you to explicitly accept them together with the <a href="/privacy">Privacy Policy</a>. If you do not agree, please do not use the Site.</p>
  <h2>3. Access to the Site</h2>
  <p>The Site is free. Browsing does not require an account; an optional account can be created by logging in with Discord. The Publisher makes reasonable efforts to keep it available but does not guarantee uninterrupted access and may suspend, modify or close it at any time, in particular for maintenance.</p>
  <p>If you are under the age of digital consent in your country (15 in France, 13 to 16 elsewhere in the EU), you must have the permission of a parent or legal guardian before submitting a time.</p>
  <h2>4. Submitting times</h2>
  <p>When you submit a time, you confirm that:</p>
  <ul>
    <li>the time was set by you, personally, on an unmodified copy of the game, on its original console: Mario Kart 8 Deluxe on a Nintendo Switch console, Mario Kart World on a Nintendo Switch 2 console, Mario Kart 8 on a Wii U console, Mario Kart 7 on a console of the Nintendo 3DS family, Mario Kart DS on a console of the Nintendo DS or 3DS family, Mario Kart Wii on a Wii or Wii U console;</li>
    <li>the time is not tool-assisted (TAS): no slow motion, frame advance, save states, recorded or automated inputs;</li>
    <li>no cheat, hacked save, modified game file, emulator speed-up, macro or any other unfair tool was used;</li>
    <li>the proof you provide is genuine, unedited and shows the submitted time;</li>
    <li>you have the right to share the proof (e.g. you made the video or screenshot yourself) and it does not infringe anyone else's rights.</li>
  </ul>
  <p>Each submission must be confirmed with a Discord account: either by logging in with Discord on the Site, or by using the <code>/verif</code> command on our Discord server. The first verified submission links your player name to your Discord account: afterwards, only this account can submit times under that name, and each Discord account can only be linked to one player name. Your player name can be changed from your account page (once every 7 days); to link it to another Discord account, contact a moderator. You can delete your account and all your times at any time from your account page.</p>
  <p>Only one player name may be used per person. Do not submit times under someone else's name.</p>
  <h2>5. Moderation</h2>
  <p>Every submission is reviewed by volunteer moderators before publication. Moderators may approve or reject any submission at their sole discretion, may ask for additional proof, and may remove an approved time or a player from the leaderboard at any time if a rule appears to have been broken. Moderation decisions are not subject to any compensation.</p>
  <h2>6. Content you submit</h2>
  <p>You remain the owner of the proofs you submit. By submitting them, you grant the Publisher a free, non-exclusive, worldwide licence to store, reproduce and display them on the Site and to share them with moderators, for as long as the time is displayed, solely for the purpose of running the leaderboard.</p>
  <p>You must not submit content that is illegal, offensive, hateful, sexually explicit, violent, defamatory, contains personal data of other people, or is unrelated to the submitted time. The same applies to player names, comments and profile pictures; moderators may remove a profile picture at any time.</p>
  <h2>7. Prohibited behaviour</h2>
  <ul>
    <li>Attempting to disrupt, overload or gain unauthorised access to the Site or its database;</li>
    <li>Sending spam or automated submissions;</li>
    <li>Impersonating another player or a moderator;</li>
    <li>Harassing other players or moderators.</li>
  </ul>
  <p>Any breach may lead to the removal of your times and a ban from submitting.</p>
  <h2>8. Intellectual property</h2>
  <p>Mario Kart, Nintendo Switch, Nintendo Switch 2, Wii U, Nintendo 3DS, Nintendo DS, Wii and the names of tracks and cups are trademarks of Nintendo. The Site is a fan project, is not affiliated with, endorsed or sponsored by Nintendo${L.trackImages || L.partImages
  ? '. Track preview images and combo icons (characters, vehicle parts) come from Mario Kart 8 Deluxe, © Nintendo, and are shown only to help identify the tracks and combos; they will be removed on request of the rights holder'
  : ', and does not use any game assets'}. All other elements of the Site (design, code, texts) belong to the Publisher, unless stated otherwise.</p>
  <h2>9. Liability</h2>
  <p>The Site and the leaderboards are provided "as is", for entertainment purposes only. The Publisher does not guarantee that the rankings are complete or error-free and cannot be held liable for any indirect damage resulting from the use of the Site. External links (videos, social networks) are under the sole responsibility of their publishers.</p>
  <h2>10. Personal data</h2>
  <p>The processing of your personal data is described in the <a href="/privacy">Privacy Policy</a>.</p>
  <h2>11. Changes</h2>
  <p>These Terms may be updated at any time. The date of the last update is shown at the top of this page. Continuing to use the Site after a change means you accept the new version.</p>
  <h2>12. Governing law</h2>
  <p>These Terms are governed by French law. In the event of a dispute, please contact us first so we can try to find an amicable solution. If no solution is found, the competent French courts will have jurisdiction, without prejudice to any mandatory consumer protection rules of your country of residence.</p>
  <h2>13. Contact</h2>
  <p>Any question about these Terms: ${mail(L.contactEmail)}${L.discordInvite ? ` or on our <a href="${esc(L.discordInvite)}" target="_blank" rel="noopener">Discord server</a>` : ''}.</p>`, 'Conditions d’utilisation');
  const privacy = () => legalPage('Privacy Policy', `How ${SITE} handles your personal data (GDPR).`, '/privacy', `
  <p>This policy explains what personal data <b>${esc(L.siteName)}</b> collects, why, and what your rights are, in accordance with the EU General Data Protection Regulation (GDPR).</p>
  <h2>1. Data controller</h2>
  <p>${v(L.owner)}, ${v(L.ownerAddress)} — contact: ${mail(L.contactEmail)}.</p>
  <h2>2. Data we collect</h2>
  <p><b>When you submit a time</b> (all provided by you):</p>
  <ul>
    <li>player name and country (your world region, e.g. Europe, is deduced from your country);</li>
    <li>track, engine class, time and, if you give it, the combo you used;</li>
    <li>your proof: a link or an uploaded image/video — note that a proof may contain your in-game name, your voice or your image if you include them;</li>
    <li>an optional comment;</li>
    <li>your <b>Discord user ID and username</b>, when you confirm the submission with <code>/verif</code>;</li>
    <li>if you <b>log in with Discord</b>: your Discord user ID, username and avatar. We never receive your email address or password, and we do not keep the access token Discord gives us. While you are logged in, we also record the time of your last activity on the Site (at most once a minute), used only for the Site's internal statistics (e.g. number of players online) and deleted with your session;</li>
    <li>if you <b>choose a profile picture</b> on your account page (optional): your Discord avatar, your MKCentral profile picture or an image you upload. A copy is stored on our server and shown publicly on your player page, in its preview image and in the Discord <code>/profil</code> command. A Discord or MKCentral picture is updated when you change it there. You can remove it at any time; it is deleted with your account;</li>
    <li>if your Discord account is linked to a public profile on <b>MKCentral</b> (mkcentral.com): the public information of that profile (MKCentral player name, country and team), refreshed every 7 days;</li>
    <li>if your Discord account is linked to a player and you are on the MK8DX Times Discord server: whether you <b>boost the server</b> and whether you have its <b>supporter role</b>, with the date since when, shown as badges on your player page and in <code>/profil</code>. This is read from the server and removed when you stop boosting, lose the role or leave the server;</li>
    <li>the date of submission, and the review result (approved/rejected, moderator name, optional reason).</li>
    <li>if you take part in a <a href="/events">contest</a>: when you join our Discord server, the invite link you used and who created it (to count the invitations), and, if you win, your winning code and the payment details you send us to receive the prize (deleted once the prize is paid, except where the law requires keeping a proof of payment).</li>
  </ul>
  <p><b>Technical data:</b> your IP address is used temporarily, in memory only, to limit the number of submissions (anti-spam). It is never written to our database and is forgotten within 10 minutes. Our hosting provider may keep standard server logs for security purposes.</p>
  <p><b>Audience measurement (without cookies):</b> to know how many people use the Site and which pages are useful, the Site records, for each page you view: the page address, the time you spent on it while it was visible, the site that sent you there (only its domain name), the type of device, the browser and system family (e.g. “mobile, Chrome, Android”), your browser language, your country (given by our network provider, from your IP address, never the address itself), whether you are logged in, and a few actions (for example opening the search, watching a proof video or sending the submit form, with the search result you picked). To count visitors, a code is computed from your IP address, your browser and a random key that changes every day; the IP address itself is never stored, the daily key is deleted, and the code cannot link two days together nor identify you. No cookie and nothing on your device is used for this. If your browser sends a <b>Do Not Track</b> or <b>Global Privacy Control</b> signal, nothing is recorded. Bots and administrators are not counted. These statistics are only seen by the administrators and are deleted after 13 months.</p>
  <p><b>Our Discord server:</b> if you are on the MK8DX Times Discord server, our bot counts, to follow the growth of the community: when you join or leave the server, how many messages you post per channel and per day, and how many minutes you spend in voice channels. <b>The content of your messages is never read nor stored.</b> These counts are only seen by the administrators (and, as server-wide totals, in a weekly summary in the staff channel). The counts per member are deleted after 90 days; the totals for the whole server, which no longer relate to anyone, are kept.</p>
  <p>We do not ask for your email address or real name, and we do not use any third-party analytics or advertising tools.</p>
  <h2>3. Purposes and legal bases</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Purpose</th><th>Legal basis</th></tr></thead>
    <tbody>
      <tr><td>Reviewing your submission and publishing it on the leaderboards</td><td>Performance of the service you request by accepting the Terms of Use (Art. 6(1)(b) GDPR)</td></tr>
      <tr><td>Checking that you own your player name (Discord verification) and sending you notifications by Discord direct message (time approved and, if you turn them on, time received or rejected, overtaken in a top 10)</td><td>Performance of the service you request (Art. 6(1)(b) GDPR) and our legitimate interest in preventing impersonation (Art. 6(1)(f) GDPR)</td></tr>
      <tr><td>Showing a link to your public MKCentral profile and team on your player page, and pre-filling your player name and country when you create your account</td><td>Our legitimate interest in connecting the Site with the competitive community (Art. 6(1)(f) GDPR)</td></tr>
      <tr><td>Showing the server booster and supporter badges on your player page</td><td>Our legitimate interest in thanking the people who support the Site (Art. 6(1)(f) GDPR)</td></tr>
      <tr><td>Measuring the audience of the Site without cookies, and following the activity of our Discord server, to improve them</td><td>Our legitimate interest in understanding how the Site and the community are used (Art. 6(1)(f) GDPR). You can object at any time: turn on Do Not Track / Global Privacy Control in your browser, or contact us for the Discord counts</td></tr>
      <tr><td>Preventing spam and abuse</td><td>Our legitimate interest in keeping the Site working (Art. 6(1)(f) GDPR)</td></tr>
      <tr><td>Answering your requests</td><td>Our legitimate interest / legal obligations</td></tr>
    </tbody></table></div>
  <h2>4. What is public</h2>
  <p>Once a time is approved, the following are <b>publicly visible</b> on the Site: player name, country and world region, times, rankings, points and proof (link or file). Rejected and pending submissions are never public. The link between your player name and your Discord account is <b>not</b> displayed on the Site; it is only visible to the moderators.</p>
  <p>If your Discord account is linked to a public MKCentral profile, your player page also shows a link to it, with your MKCentral name and team.</p>
  <h2>5. Who receives your data</h2>
  <ul>
    <li><b>Moderators</b>: each submission is sent, with the Discord account that confirmed it, to a private channel of our Discord server, where volunteer moderators review it. Our Discord bot also sends you a direct message when your time is approved, when you win a contest (your winning code) and when a private leaderboard you created ends. Other messages are off by default and only sent if you turn them on with its <code>/dm</code> command (you can turn them off again at any time): your verification code, confirmation that your time is waiting for review, the rejection of a time, and a notice when someone overtakes or ties you in the top 10 of a track. Discord is operated by Discord Inc. (United States); data transferred to it is covered by the EU-US Data Privacy Framework and/or the European Commission's Standard Contractual Clauses. See <a href="https://discord.com/privacy" target="_blank" rel="noopener">Discord's privacy policy</a>.</li>
    <li><b>MKCentral</b> (mkcentral.com): to find your public MKCentral profile, the Site sends your Discord user ID to the public MKCentral registry, and nothing else. If you have no visible profile there, nothing is shown.</li>
    <li><b>Our hosting provider</b>: ${v(L.hostName)}, which stores the Site and its database.</li>
  </ul>
  <p>Your data is never sold or used for advertising.</p>
  <h2>6. Retention</h2>
  <ul>
    <li><b>Approved times</b>: kept as long as they are displayed on the leaderboard, or until you ask for their deletion.</li>
    <li><b>Rejected submissions</b>: automatically deleted, including any uploaded file, ${L.rejectedRetentionDays} days after the review.</li>
    <li><b>Pending submissions</b>: kept until they are reviewed. Submissions that are never confirmed on Discord are deleted, including any uploaded file, after 24 hours.</li>
    <li><b>Verification codes</b>: valid for 10 minutes, then deleted.</li>
    <li><b>Link between your player name and your Discord account</b>: kept as long as your player profile exists.</li>
    <li><b>Account</b>: kept until you delete it from your account page, which immediately deletes your profile, all your times and your proof files.</li>
    <li><b>Choice to receive the bot's optional direct messages</b>: kept until you turn them off or delete your account.</li>
    <li><b>Login sessions</b>: 30 days, or until you log out.</li>
    <li><b>Audience measurement</b>: 13 months. The daily key used to count visitors is deleted after one day.</li>
    <li><b>Discord server activity</b>: counts per member 90 days; totals for the whole server kept.</li>
    <li>The Discord review message may remain in the moderators' private channel; it is deleted on request.</li>
  </ul>
  <h2 id="cookies">7. Cookies and local storage</h2>
  <p>The Site uses no tracking or advertising cookies, and its audience measurement uses no cookie nor local storage. Only if you log in with Discord, it sets two <b>strictly necessary</b> cookies (which do not require consent): <code>mk8_session</code>, which keeps you logged in for 30 days or until you log out, and <code>mk8_oauth</code>, which lasts 10 minutes during the login and protects it against forged requests. On your account page, your Discord avatar is loaded from Discord's servers.</p>
  <p>When you first visit the Site, a banner lets you <b>accept or refuse</b> these cookies; refusing is as easy as accepting. If you refuse, you can still browse and submit times with <code>/verif</code>, but you cannot log in, and your player name and country are not remembered in the form. Your choice is stored in your browser for 6 months, then asked again; you can change it at any time with the <b>Cookie settings</b> link at the bottom of every page. Logging out or refusing deletes the login cookie.</p>
  <p> It uses your browser's local storage, only on your device, to remember your player name and country (to pre-fill the form). A small "No connection" page is also saved in your browser, to be shown when the Site cannot be reached; it contains no personal data. You can clear all of this at any time from your browser settings. Fonts and flags are hosted on our own server: no third-party service is contacted while you browse, except external proof links you choose to open. Proof videos can be played on the Site: the player of the video site (YouTube in its privacy-enhanced mode, Twitch, Streamable or Google Drive) is only loaded when you click play, and that site may then set its own cookies under its own privacy policy. The cover image of a YouTube video is loaded from YouTube when you open a time.</p>
  <h2>8. Your rights</h2>
  <p>You have the right to access, rectify and erase your data, to restrict or object to its processing, and to data portability. If you log in with Discord, you can change your player name and country, and delete your account and all your times yourself, on your account page. Otherwise, or for any other request, contact ${mail(L.contactEmail)}, indicating your player name. As we have no accounts, we may ask you to prove that you own the player name, for example by contacting us from the Discord account linked to it. We answer within one month.</p>
  <p>You also have the right to lodge a complaint with a supervisory authority, such as the CNIL in France (<a href="https://www.cnil.fr" target="_blank" rel="noopener">cnil.fr</a>) or the authority of your country of residence.</p>
  <h2>9. Security</h2>
  <p>We take reasonable measures to protect your data (restricted access to the server and database, moderation limited to authorised Discord members). No system is perfectly secure, however.</p>
  <h2>10. Children</h2>
  <p>If you are under the age of digital consent in your country (15 in France), please ask a parent or legal guardian before submitting a time. A parent can ask us to delete a child's data at any time.</p>
  <h2>11. Changes</h2>
  <p>We may update this policy. The date of the last update is shown at the top of this page.</p>`, 'Politique de confidentialité');
  const legal = () => legalPage('Legal Notice', `Legal notice of ${SITE}: publisher, hosting and credits.`, '/legal', `
  <h2>Publisher</h2>
  <p><b>${v(L.owner)}</b><br>${v(L.ownerAddress)}<br>Email: ${mail(L.contactEmail)}</p>
  <p>Publication director: ${v(L.owner)}</p>
  <h2>Hosting</h2>
  <p><b>${v(L.hostName)}</b><br>${v(L.hostAddress)}</p>
  <h2>Nature of the site</h2>
  <p>${esc(L.siteName)} is a free, non-commercial, fan-made community leaderboard. It is not affiliated with, endorsed or sponsored by Nintendo. Mario Kart, Nintendo Switch, Nintendo Switch 2, Wii U, Nintendo 3DS, Nintendo DS and Wii are trademarks of Nintendo. Track and cup names${L.trackImages || L.partImages ? ', the track preview screenshots and the combo icons (© Nintendo),' : ''} are used only to identify the leaderboards and combos.</p>
  <h2>User content</h2>
  <p>Times and proofs are submitted by players and reviewed by volunteer moderators before publication. To report content that you believe is unlawful or infringes your rights, contact ${mail(L.contactEmail)} with the link to the page concerned and the reason for your request; it will be handled promptly.</p>
  <h2>Credits</h2>
  <p>World record data: <a href="https://mkwrs.com/" target="_blank" rel="noopener">mkwrs.com</a>.</p>${L.trackImages ? `
  <p>Track images: in-game course icons of Mario Kart 8 Deluxe and Mario Kart World, and screenshots of Mario Kart 7, Mario Kart DS and Mario Kart Wii, © Nintendo, obtained from the <a href="https://www.mariowiki.com" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>` : ''}${L.partImages ? `
  <p>Combo icons (characters, bodies, tires, gliders): Mario Kart 8 Deluxe, Mario Kart World, Mario Kart 7, Mario Kart DS and Mario Kart Wii artwork, © Nintendo, obtained from the <a href="https://www.mariowiki.com" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>` : ''}
  <p>Flags: <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noopener">flag-icons</a> (MIT licence). Fonts: Inter and Russo One (SIL Open Font License).</p>
  <p>See also the <a href="/terms">Terms of Use</a> and the <a href="/privacy">Privacy Policy</a>.</p>`, 'Mentions légales');
  const pointsEn = () => legalPage('How points work', `How the ${GAME.name} leaderboard points are calculated: 1,000 points for a record, proportional to the record time otherwise.`, '/points', `
  <h2>On a track</h2>
  <p>For each track and engine class, only your <b>best approved time</b> counts. You earn:</p>
  <p style="font-size:17px"><b>points = 1,000 × record time ÷ your time</b></p>
  <ul>
    <li>The record holder gets <b>1,000</b> points.</li>
    <li>A time 1% slower than the record is worth about <b>990</b> points.</li>
    <li>A time 10% slower is worth about <b>909</b> points.</li>
  </ul>
  <p>Every track is worth the same, whether it lasts 1:30 or 2:30.</p>
  <h2>Rankings</h2>
  <ul>
    <li><b>Players</b>: sum of your points on all tracks — being fast <i>and</i> playing many tracks both pay off.</li>
    <li><b>Countries</b>: sum of the points of all players from that country.</li>
    <li><b>Regions</b> (Europe, North America, South America, Asia, Africa, Oceania): sum of the points of all players from that part of the world. Your region is deduced from your country.</li>
  </ul>
  <p>When a new record is set, everyone's points on that track are recalculated.</p>`);

  const points = () => (fr ? {
    title: `Comment marchent les points${suffix}`,
    description: `Comment sont calculés les points du classement ${GAME.name} : 1 000 points pour un record, proportionnels au temps du record sinon.`,
    crumbs: [crumb('Comment marchent les points', h('/points'))],
    html: `
  <div class="page-head"><div><h1>Comment marchent les points</h1></div></div>
  <article class="card legal">
  <h2>Sur un circuit</h2>
  <p>Pour chaque circuit et chaque cylindrée, seul ton <b>meilleur temps validé</b> compte. Tu gagnes :</p>
  <p style="font-size:17px"><b>points = 1 000 × temps du record ÷ ton temps</b></p>
  <ul>
    <li>Le détenteur du record gagne <b>1 000</b> points.</li>
    <li>Un temps 1 % plus lent que le record vaut environ <b>990</b> points.</li>
    <li>Un temps 10 % plus lent vaut environ <b>909</b> points.</li>
  </ul>
  <p>Chaque circuit vaut autant, qu’il dure 1:30 ou 2:30.</p>
  <h2>Classements</h2>
  <ul>
    <li><b>Joueurs</b> : somme de tes points sur tous les circuits — être rapide <i>et</i> jouer beaucoup de circuits sont tous les deux récompensés.</li>
    <li><b>Pays</b> : somme des points de tous les joueurs de ce pays.</li>
    <li><b>Régions</b> (Europe, Amérique du Nord, Amérique du Sud, Asie, Afrique, Océanie) : somme des points de tous les joueurs de cette partie du monde. Ta région est déduite de ton pays.</li>
  </ul>
  <p>Quand un nouveau record est établi, les points de tout le monde sur ce circuit sont recalculés.</p>
  </article>`,
  } : pointsEn());

  return { v, mail, legalPage, terms, privacy, legal, pointsEn, points };
}
