import { Link } from 'react-router'

import LegalPage, { Block, Contact } from '/src/components/LegalPage.jsx'
import { siteConfig } from '/src/lib/siteConfig'

/*
 * /terms: what someone may expect here and what is expected of them, in the
 * same plain words as /privacy. Change CHANGED with the text.
 */

const CHANGED = 'December 23, 2026'

export default function Terms() {
  return (
    <LegalPage
      path="/terms"
      name="terms"
      icon="gavel"
      heading="The rules, plainly explained"
      lead="A few fair rules for using this site and what belongs to it. By using it you agree to them. If you don't, please don't use it."
      short="the site is free and run as a hobby. Be kind, don't break things, only upload what you may upload. What's yours stays yours. It works as well as I can make it work, but nobody promises that it always does."
      updated={CHANGED}
    >
      <Block icon="badge" title="Who runs this">
        <p>
          {siteConfig.privacyName || 'The owner of this site'} runs this site privately and for free: no ads, nothing to buy, no company behind it. You can
          write to <Contact />. How your data is handled is on the <Link to="/privacy">privacy page</Link>.
        </p>
      </Block>

      <Block icon="account_circle" title="Your account">
        <ul className="privacy-list">
          <li>You can look around without an account. Logging in goes through Discord, so you need to be old enough for Discord where you live.</li>
          <li>The account is for you alone. Keep your login safe, and say so if someone else got in.</li>
          <li>
            You can delete it yourself at any time in <Link to="/settings/account">Settings</Link>, without giving a reason. What that removes is
            explained <Link to="/privacy#deleting">here</Link>.
          </li>
          <li>What belongs to our Discord server (voting, birthdays, member profiles) is for its members, and the server's own rules count there too.</li>
        </ul>
      </Block>

      <Block icon="groups" title="Fair play">
        <p>Please don't:</p>
        <ul className="privacy-list">
          <li>insult, threaten, harass or impersonate anyone, in names, pictures, reports or anywhere else,</li>
          <li>put up anything illegal, hateful, sexual or cruel, or other people's private data,</li>
          <li>vote, pet or tap with scripts, use several accounts to get around a limit or a ban, or flood the site with requests,</li>
          <li>try to get into accounts, data or parts of the site that aren't yours.</li>
        </ul>
        <p>
          <strong>Found a security hole?</strong> Thank you. <Contact>Write to me</Contact> first, don't look at other people's data and don't break anything while
          trying it.
        </p>
      </Block>

      <Block icon="upload" title="What you upload">
        <ul className="privacy-list">
          <li>
            <strong>It stays yours.</strong> You only allow this site to store it, convert it (smaller pictures, other formats) and show it where you put
            it, for as long as it's there. Delete it and that ends.
          </li>
          <li>
            <strong>Only upload what you may upload.</strong> Your own pictures, or ones you're allowed to use. Songs in your music library are for you
            alone, and only ones you may keep a copy of.
          </li>
          <li>There are limits on size and space. They can change when the server gets full.</li>
          <li>
            Something here belongs to you and shouldn't be here? <Contact>Write to me</Contact> and say what and where, and it will be looked at.
          </li>
        </ul>
      </Block>

      <Block icon="shield" title="When someone breaks the rules">
        <p>
          Moderators can remove a picture, warn someone, limit what they can do for a while or ban them from logging in; the owners can delete an account.
          They look at what happened first, and the person is told why. If you think it was wrong, <Contact>write to me</Contact>.
        </p>
      </Block>

      <Block icon="extension" title="Your dash and the services you connect">
        <ul className="privacy-list">
          <li>Services you connect to your dash stay your own business: their terms count, and you decide what gets access. Removing one here ends it.</li>
          <li>
            Search results, maps, weather, prices, translations and feeds come from others (see the <Link to="/credits">credits</Link>). They can be
            wrong, late or missing.
          </li>
          <li>
            Don't rely on timers, the calculator, conversions or notifications where a mistake would be costly or dangerous. They're made with care, but
            check what matters.
          </li>
          <li>Links lead to pages this site has no control over.</li>
        </ul>
      </Block>

      <Block icon="cloud" title="No promises, and who pays for damage">
        <p>
          This runs on one server at home. It can be slow, offline, changed or shut down, and things can get lost even though there are backups. Keep your own
          copy of what's important to you; your dash can be exported in its settings.
        </p>
        <p>
          For damage caused on purpose or by gross negligence, for harm to life, body or health, and wherever the law says so, the owner is liable without
          limit. For slight negligence only when a duty is broken that using the site depends on, and then only for damage that is typical and could be
          foreseen. Beyond that there is no liability. Rights the law gives you as a consumer stay untouched.
        </p>
      </Block>

      <Block icon="code" title="Code, names and pictures">
        <p>
          The site's code is open source under the <Link to="/license">Apache License 2.0</Link>: use it, change it, and name where it's from. That is
          about the code. Bongo Cat, brand names, logos, fonts and sounds belong to the people named in the <Link to="/credits">credits</Link>, and
          members' pictures and texts belong to the members.
        </p>
      </Block>

      <Block icon="update" title="When these rules change">
        <p>
          The site keeps growing, so this page changes now and then. What's written here counts; below is when it last changed. If one of these rules
          turns out not to be valid, the others still are.
        </p>
      </Block>
    </LegalPage>
  )
}
