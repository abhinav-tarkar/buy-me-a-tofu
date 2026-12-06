import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { contactEmail } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <LegalPage title="Privacy policy" updated="6 December 2026">
      <p>
        This template describes how a typical Buy Me a Tofu instance handles personal data. If you run your own
        instance, review it with a qualified professional and update it to match your setup and jurisdiction
        (for India, including the Digital Personal Data Protection Act, 2023).
      </p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account data:</strong> email address, display name and a password hash (managed by our authentication provider; we never see your password).</li>
        <li><strong>Creator profile:</strong> username, bio, description, links, images and payment settings you choose to add.</li>
        <li><strong>Contributions:</strong> amount, optional name and message, status, timestamps and gateway payment IDs.</li>
        <li><strong>Security data:</strong> a salted, one-way hash of IP addresses used for rate limiting and abuse prevention.</li>
      </ul>
      <h2>What we never collect</h2>
      <ul>
        <li>UPI PINs, OTPs, card numbers, CVVs or bank passwords. Payments are entered directly in the payment gateway or your UPI app.</li>
        <li>Advertising or cross-site tracking data. We do not use third-party trackers or sell data.</li>
      </ul>
      <h2>Cookies and local storage</h2>
      <ul>
        <li>Session cookies to keep you signed in (strictly necessary).</li>
        <li>A language cookie (<code>NEXT_LOCALE</code>) remembering your chosen language.</li>
        <li>Your theme choice is stored in your browser&apos;s local storage.</li>
      </ul>
      <h2>Payment gateways</h2>
      <p>
        When you pay via a gateway such as Razorpay, that gateway processes your payment under its own privacy policy.
        Money is paid to the creator&apos;s own gateway account or UPI ID; this platform does not hold funds.
      </p>
      <h2>Public information</h2>
      <p>
        Creator pages are public. If you support a creator and do not choose &quot;anonymous&quot;, your name and message may
        appear on their page. Creators can see contributions made to them.
      </p>
      <h2>Retention</h2>
      <p>
        Financial records are kept as long as needed for accounting, tax and dispute purposes. Rate-limit records are
        deleted within a day and webhook logs within 90 days.
      </p>
      <h2>Your rights</h2>
      <p>
        You can access and edit your profile at any time from your dashboard. To request a copy or deletion of your
        data, contact <a className="text-primary underline" href={`mailto:${email}`}>{email}</a>.
      </p>
      <p className="text-sm text-muted-foreground">If this policy is translated, the English version prevails.</p>
    </LegalPage>
  );
}
