import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy Policy · ${site.name}`,
  description: `How ${site.name} collects, uses, and protects your information.`,
};

const UPDATED = "December 3, 2026";

export default function PrivacyPolicyPage() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <LegalPage eyebrow="Legal" title="Privacy Policy" updated={UPDATED}>
      <p>
        This Privacy Policy explains how {site.name} (&ldquo;{site.name}&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;)
        collects, uses, shares, and protects information when you use our website, web studio, iPhone app, and
        related services (together, the &ldquo;Service&rdquo;). {site.operator && <>The Service is operated by {site.operator}. </>}
        If you have any questions, contact us at {mail}.
      </p>

      <h2>1. Information we collect</h2>
      <h3>Information you give us</h3>
      <ul>
        <li>
          <strong>Account information:</strong> your email address, an optional display name, and a password. Passwords
          are stored only as a salted one-way hash (bcrypt); we never store or see your password in plain text.
        </li>
        <li>
          <strong>Content you upload:</strong> audio files (songs), video clips, images, custom fonts and glyphs you
          create, lyrics, captions, and the settings and edits you make to batches and videos (&ldquo;User
          Content&rdquo;).
        </li>
        <li>
          <strong>Messages:</strong> the name, email address, and message you send us through the contact form or by
          email.
        </li>
        <li>
          <strong>Reviews:</strong> if you leave a review, your rating, the text you write, and the display name you
          choose.
        </li>
      </ul>
      <h3>Information collected automatically</h3>
      <ul>
        <li>
          <strong>Usage and device data:</strong> pages and features used, export counts, approximate timestamps,
          browser type, operating system, and IP address, collected through server logs.
        </li>
        <li>
          <strong>Cookies:</strong> we use a single strictly necessary, HTTP-only session cookie to keep you signed in.
          We do not use advertising cookies or cross-site tracking. Songs you drop before signing in are held in your
          own browser&rsquo;s storage (IndexedDB) until you continue to the studio.
        </li>
      </ul>
      <h3>Information from third parties</h3>
      <ul>
        <li>
          <strong>TikTok:</strong> if you connect a TikTok account, we receive the data described in Section 4.
        </li>
        <li>
          <strong>Payments:</strong> our payment provider tells us your subscription status, plan, billing interval,
          and a customer reference. We never receive or store your full card details.
        </li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li>To provide the Service: process your audio, detect beats, transcribe lyrics, render and export videos, and store your projects.</li>
        <li>To create and secure your account, authenticate you, and prevent fraud, abuse, and spam.</li>
        <li>To deliver videos you schedule to the TikTok accounts you connect.</li>
        <li>To manage subscriptions, enforce plan limits, and provide customer support.</li>
        <li>To maintain, debug, and improve the reliability and performance of the Service.</li>
        <li>To comply with legal obligations and enforce our <Link href="/terms">Terms of Service</Link>.</li>
      </ul>
      <p>
        We do not sell your personal information, and we do not use your User Content to train our own or third-party
        machine-learning models.
      </p>

      <h2>3. AI transcription</h2>
      <p>
        To write and time your lyric captions automatically, the audio of the section of the song you select is sent
        to OpenAI&rsquo;s speech-to-text API. OpenAI processes the audio on our behalf to return a transcript with
        word timings. Under OpenAI&rsquo;s API data-usage terms, data submitted through the API is not used to train
        OpenAI&rsquo;s models and is retained by OpenAI only for a limited period for abuse monitoring before deletion.
        The returned transcript is stored with your song so you can edit it.
      </p>

      <h2>4. TikTok integration</h2>
      <p>
        Connecting TikTok is optional and only happens when you sign in with TikTok from the Manager page and approve
        the requested permissions. We request only the following scopes:
      </p>
      <ul>
        <li>
          <strong>user.info.basic</strong>: your TikTok open ID, display name, username, and avatar image, so we can
          show which account a video will be sent to.
        </li>
        <li>
          <strong>video.upload</strong>: permission to send a video you scheduled to your TikTok account&rsquo;s inbox
          as a draft. You review and press Post inside TikTok yourself; we cannot publish publicly on your behalf, and
          we cannot read, edit, or delete your existing TikTok videos, comments, followers, or messages.
        </li>
      </ul>
      <p>
        We store the access and refresh tokens TikTok issues so scheduled videos can be delivered. Tokens are stored in
        our database, which is encrypted at rest by our database provider, are accessible only to our servers, and are
        never shared with anyone else. You can revoke access at any time by disconnecting the account in Manager or
        from TikTok&rsquo;s own settings (Settings and privacy &rarr; Security &rarr; Apps and services). When you
        disconnect an account or delete your {site.name} account, we delete the associated tokens and profile data.
      </p>

      <h2>5. How we share information</h2>
      <p>We share information only with service providers that help us run the Service, under contracts that limit their use of it:</p>
      <ul>
        <li><strong>Vercel</strong> &ndash; hosting, and Vercel Blob storage for uploaded audio, clips, fonts, and exported videos.</li>
        <li><strong>Neon</strong> &ndash; managed Postgres database for account and project data.</li>
        <li><strong>OpenAI</strong> &ndash; speech-to-text transcription, as described above.</li>
        <li>
          <strong>Polar</strong> &ndash; checkout and subscription billing. Polar acts as the merchant of record for
          purchases and processes payment data under its own privacy policy.
        </li>
        <li><strong>TikTok</strong> &ndash; only when you connect an account and schedule a video to it.</li>
        <li><strong>Email delivery provider</strong> &ndash; to send support replies and essential account emails.</li>
        <li><strong>Stock footage providers</strong> &ndash; search terms you enter may be sent to fetch royalty-free clips.</li>
      </ul>
      <p>
        We may also disclose information if required by law, to protect the rights, safety, or property of our users or
        others, or as part of a merger, acquisition, or sale of assets, in which case this policy will continue to
        apply to your information.
      </p>

      <h2>6. Data retention</h2>
      <p>
        We keep your account and User Content for as long as your account is active. You can delete individual songs,
        clips, fonts, batches, and videos at any time. When you delete your account, we delete your personal
        information and User Content from our active systems within 30 days, except where we must keep limited
        records (for example, billing records) to meet legal, tax, or accounting obligations. Backups are overwritten
        on a rolling schedule.
      </p>

      <h2>7. Security</h2>
      <p>
        We use HTTPS for all traffic, HTTP-only signed session cookies, hashed passwords, provider-level encryption at
        rest, and least-privilege access to production systems. No method of transmission or storage is perfectly
        secure, so we cannot guarantee absolute security, but we work to protect your information and will notify you
        of a breach where the law requires.
      </p>

      <h2>8. Your rights and choices</h2>
      <p>
        Depending on where you live (including the EEA, the UK, and California), you may have the right to access,
        correct, export, or delete your personal information, to object to or restrict certain processing, and to
        withdraw consent. You can update most information from your account page, and you can exercise any of these
        rights by emailing {mail}. We will not discriminate against you for exercising them. If you are in the EEA or UK
        you may also lodge a complaint with your local data-protection authority.
      </p>
      <p>
        Where the GDPR applies, we process your information to perform our contract with you (providing the Service),
        for our legitimate interests (security, fraud prevention, and improving the Service), to comply with legal
        obligations, and with your consent (for example, when you connect TikTok).
      </p>

      <h2>9. International transfers</h2>
      <p>
        Our providers may process information in the United States and other countries. Where required, we rely on
        appropriate safeguards such as the European Commission&rsquo;s Standard Contractual Clauses.
      </p>

      <h2>10. Children</h2>
      <p>
        The Service is not directed to children under 13 (or the minimum age required in your country), and we do not
        knowingly collect their personal information. If you believe a child has given us information, contact us and
        we will delete it.
      </p>

      <h2>11. Changes to this policy</h2>
      <p>
        We may update this policy from time to time. If we make material changes, we will notify you by email or
        through the Service before they take effect. The &ldquo;Last updated&rdquo; date above shows when this policy
        was last revised.
      </p>

      <h2>12. Contact</h2>
      <p>Questions or requests about privacy can be sent to {mail}.</p>
    </LegalPage>
  );
}
