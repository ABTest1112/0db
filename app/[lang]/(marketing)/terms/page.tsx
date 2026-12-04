import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: `Terms of Service · ${site.name}`,
  description: `The terms that apply when you use ${site.name}.`,
};

const UPDATED = "December 3, 2026";

export default function TermsPage() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <LegalPage eyebrow="Legal" title="Terms of Service" updated={UPDATED}>
      <p>
        These Terms of Service (&ldquo;Terms&rdquo;) govern your access to and use of {site.name}, including our
        website, web studio, iPhone app, and related services (the &ldquo;Service&rdquo;).{" "}
        {site.operator && <>The Service is operated by {site.operator}. </>}By creating an account or using the
        Service, you agree to these Terms and to our <Link href="/privacy-policy">Privacy Policy</Link>. If you do not
        agree, do not use the Service.
      </p>

      <h2>1. Eligibility and accounts</h2>
      <p>
        You must be at least 13 years old (or the minimum age of digital consent in your country) to use the Service,
        and old enough to form a binding contract where you live, or have permission from a parent or guardian. You
        are responsible for the accuracy of your account information, for keeping your password confidential, and for
        all activity under your account. Tell us promptly at {mail} if you suspect unauthorized use.
      </p>

      <h2>2. The Service</h2>
      <p>
        {site.name} lets you upload music and footage, automatically detect beats and transcribe lyrics, generate
        batches of captioned videos, edit and export them, create caption fonts, and optionally deliver videos to
        connected TikTok accounts. Features may change over time, and some features are available only on paid plans.
        Automated outputs such as beat detection and lyric transcription may contain mistakes; you are responsible for
        reviewing your videos before you publish them.
      </p>

      <h2>3. Your content</h2>
      <p>
        You keep all rights you have in the audio, video, images, lyrics, fonts, and other material you upload or
        create (&ldquo;User Content&rdquo;). You grant us a worldwide, non-exclusive, royalty-free license to host,
        store, copy, process, transcode, transcribe, and display your User Content solely to operate, secure, and
        provide the Service to you, including sending it to the service providers described in our Privacy Policy and
        to the third-party platforms you choose. This license ends when you delete the content or your account, except
        for copies kept in routine backups for a limited time or as required by law.
      </p>
      <p>You represent and warrant that:</p>
      <ul>
        <li>you own or have all necessary rights, licenses, and permissions for your User Content, including the master recording, the composition, and any footage, likenesses, and fonts it contains;</li>
        <li>your User Content and your use of the Service do not infringe anyone&rsquo;s intellectual property, publicity, or privacy rights; and</li>
        <li>your User Content complies with these Terms and applicable law.</li>
      </ul>

      <h2>4. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>upload content you do not have the rights to, or that is unlawful, defamatory, harassing, hateful, sexually exploitative, or that promotes violence;</li>
        <li>use the Service to spam, mislead, or impersonate any person or artist;</li>
        <li>interfere with or disrupt the Service, probe or test its vulnerabilities without permission, or bypass rate limits, plan limits, or security controls;</li>
        <li>scrape, reverse engineer, or resell the Service, or use it to build a competing product; or</li>
        <li>use third-party integrations, including TikTok, in a way that violates that platform&rsquo;s terms, community guidelines, or policies.</li>
      </ul>
      <p>We may remove content or suspend accounts that we reasonably believe violate these Terms.</p>

      <h2>5. Third-party services</h2>
      <p>
        The Service integrates with third parties such as TikTok (account connection and draft delivery), OpenAI
        (speech-to-text transcription), Vercel (hosting and Vercel Blob file storage), stock footage libraries, and
        Polar (payments). Your use of those services is governed by their own terms and privacy policies, and we are
        not responsible for them. When you connect TikTok, you authorize us to send videos you schedule to that
        account&rsquo;s inbox as drafts; you decide whether and when to post them. You can disconnect at any time.
      </p>
      <p>
        Stock footage offered inside the Service is provided under the license terms of its source library. You are
        responsible for complying with those terms when you publish videos that include it.
      </p>

      <h2>6. Plans, payments, and cancellation</h2>
      <p>
        Some features require a paid subscription. Purchases are processed by Polar, which acts as the merchant of
        record and is the seller of record for your order; Polar&rsquo;s terms apply to the transaction, and Polar
        handles payment processing, invoicing, and applicable sales tax or VAT. Subscriptions renew automatically at
        the end of each billing period (monthly or annually) at the then-current price until you cancel. You can cancel
        anytime from your account page; cancellation takes effect at the end of the current billing period, and you
        keep access until then. Except where required by law or stated at checkout, payments are non-refundable. We may
        change prices or plan limits with reasonable advance notice; changes apply from your next billing period.
      </p>
      <p>
        Free plans and trials may have limits on exports, batch sizes, or features, and we may change or end free
        offerings at any time.
      </p>

      <h2>7. Our intellectual property</h2>
      <p>
        The Service, including its software, design, caption styles, templates, and branding, is owned by us and our
        licensors and is protected by intellectual property laws. Subject to these Terms, we grant you a limited,
        non-exclusive, non-transferable, revocable license to use the Service. You may freely publish the videos you
        export, subject to your rights in the underlying User Content and any stock footage license terms.
      </p>

      <h2>8. Copyright complaints</h2>
      <p>
        We respect intellectual property rights. If you believe content on the Service infringes your copyright, send a
        notice to {mail} including: your contact details, a description of the work, the location of the material,
        a statement of good-faith belief that the use is unauthorized, a statement under penalty of perjury that your
        notice is accurate and that you are the owner or authorized to act, and your physical or electronic signature.
        We may terminate the accounts of repeat infringers.
      </p>

      <h2>9. Termination</h2>
      <p>
        You may stop using the Service and delete your account at any time. We may suspend or terminate your access if
        you materially breach these Terms, if required by law, or if continuing to provide the Service to you would
        create legal or security risk. Sections that by their nature should survive termination (including ownership,
        disclaimers, limitations of liability, and indemnity) will survive.
      </p>

      <h2>10. Disclaimers</h2>
      <p>
        THE SERVICE IS PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE&rdquo;, WITHOUT WARRANTIES OF ANY KIND,
        WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
        PURPOSE, TITLE, AND NON-INFRINGEMENT. WE DO NOT GUARANTEE THAT THE SERVICE WILL BE UNINTERRUPTED OR ERROR-FREE,
        THAT TRANSCRIPTIONS OR BEAT DETECTION WILL BE ACCURATE, OR THAT ANY VIDEO WILL ACHIEVE A PARTICULAR REACH OR
        RESULT ON ANY PLATFORM.
      </p>

      <h2>11. Limitation of liability</h2>
      <p>
        TO THE MAXIMUM EXTENT PERMITTED BY LAW, WE WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
        CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF PROFITS, REVENUE, DATA, OR GOODWILL, ARISING OUT OF OR
        RELATED TO YOUR USE OF THE SERVICE. OUR TOTAL LIABILITY FOR ANY CLAIM RELATING TO THE SERVICE WILL NOT EXCEED
        THE GREATER OF THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM OR USD $50. Some jurisdictions do not
        allow these limitations, so they may not apply to you.
      </p>

      <h2>12. Indemnity</h2>
      <p>
        You agree to indemnify and hold us harmless from claims, damages, and expenses (including reasonable legal
        fees) arising from your User Content, your use of the Service, or your violation of these Terms or of any third
        party&rsquo;s rights.
      </p>

      <h2>13. Changes to these Terms</h2>
      <p>
        We may update these Terms from time to time. If we make material changes, we will notify you by email or
        through the Service before they take effect. Continuing to use the Service after changes take effect means you
        accept the updated Terms.
      </p>

      <h2>14. General</h2>
      <p>
        These Terms are the entire agreement between you and us about the Service. If any provision is found
        unenforceable, the rest remain in effect. Our failure to enforce a provision is not a waiver. You may not
        assign these Terms without our consent; we may assign them in connection with a merger, acquisition, or sale of
        assets. Nothing in these Terms limits any rights you have under mandatory consumer protection laws where you
        live.
      </p>

      <h2>15. Contact</h2>
      <p>Questions about these Terms can be sent to {mail}.</p>
    </LegalPage>
  );
}
